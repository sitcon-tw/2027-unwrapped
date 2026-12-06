// Kimi Code adapter (MoonshotAI/kimi-code), plus the archived Python Kimi CLI (MoonshotAI/kimi-cli).
//
// Kimi Code: <home>/sessions/<workdir bucket>/<sessionId>/agents/<agentId>/wire.jsonl, where
// home is $KIMI_CODE_HOME or ~/.kimi-code. agents/main is the main agent; every other agent dir
// is a subagent (non-human session). state.json beside agents/ holds the cwd. Line 1 is a
// metadata header; every other line is {type, agentId, …payload, time (epoch ms)}.
// Human prompts: turn.prompt / turn.steer with origin 'user' (skills, plugin commands,
// injections, cron, hooks and retries have other origins); text from the `input` text parts.
// Replies: context.append_loop_event step.end, one per model step, model from event.model or the
// last usage.record / config.update modelAlias. Tools: loop event tool.call, `name`. Interrupt:
// turn.cancel (reason user_cancelled). Plan: plan_mode.enter. A fork copies its parent's records
// (same time and ids), so records are deduplicated on (time, type, promptId, toolCallId).
//
// Kimi CLI (legacy, archived): <share>/sessions/<md5(cwd)>/<uuid>/wire.jsonl, where share is
// $KIMI_SHARE_DIR or ~/.kimi, and kimi.json maps cwds to buckets. Lines are {timestamp (unix s),
// message: {type, payload}}: TurnBegin / SteerInput user_input is a human prompt, StepBegin one
// reply (the wire has no model id), ToolCall function.name a tool, StepInterrupted an interrupt,
// StatusUpdate plan_mode a plan session, SubagentEvent a nested subagent event (its tool calls go
// to a non-human session). Kimi Code migrates these sessions to ses_<uuid>, so a legacy session
// whose migrated copy exists is skipped.
//
// Bare slash commands are dropped. Never read: tool arguments and results, context messages,
// system prompts, thinking, titles and last prompts, config.toml (it holds API keys), Kimi Work
// (desktop) sessions. The reviver drops those keys and the bulky record types are skipped
// before parsing.

import { createHash } from 'node:crypto'
import { join } from 'node:path'

import { AGENT } from '../dicts'
import { lines, parseLine } from '../jsonl'
import type { CollectContext } from '../modules/types'
import type { AgentAdapter, AgentEvent, AgentSession, AgentSourceData } from './types'
import { arr, exists, list, readJson, rec, Seen, str, when } from './util'

const DROP_KEYS = new Set([
  'args',
  'arguments',
  'result',
  'return_value',
  'output',
  'systemPrompt',
  'tools',
  'think',
  'title',
  'custom_title',
  'lastPrompt',
  'toolCallDisplays',
  'display',
])

const reviver = (key: string, value: unknown): unknown => (DROP_KEYS.has(key) ? undefined : value)

/** Records never needed, skipped before parsing (context copies, tool output, streaming). */
const SKIP_CODE =
  /^\{"type":"(context\.append_message|context\.apply_compaction|changeNotifier\.snapshot|plan\.revision)"/
const SKIP_LEGACY =
  /"type":"(ToolResult|ToolCallPart|ContentPart|PlanDisplay|ApprovalRequest|ApprovalResponse)"/

/** A bare slash command (`/model`, `/clear foo`), not a path like /Users/x. */
const SLASH = /^\/[a-z][\w:-]*(\s|$)/i

function inputText(v: unknown): string | undefined {
  if (typeof v === 'string') return v
  const out: string[] = []
  for (const p of arr(v)) {
    const r = rec(p)
    if (r?.type === 'text' && typeof r.text === 'string') out.push(r.text)
  }
  return out.length ? out.join('\n') : undefined
}

function typed(text: string | undefined): text is string {
  return text !== undefined && text.trim() !== '' && !SLASH.test(text.trim())
}

async function readCodeWire(
  path: string,
  session: AgentSession,
  seen: Seen,
  cwds: Set<string>,
): Promise<void> {
  let model = ''
  const ev = (e: AgentEvent) => session.events.push(e)
  for await (const line of lines(path)) {
    if (SKIP_CODE.test(line)) continue
    const r = parseLine(line, reviver)
    if (!r) continue
    const type = str(r.type)
    if (type === 'config.update') {
      model = str(r.modelAlias) ?? model
      const cwd = str(rec(r.environmentDisclosure)?.cwd)
      if (cwd) cwds.add(cwd)
      continue
    }
    if (type === 'usage.record') {
      model = str(r.model) ?? model
      continue
    }
    const w = when(r.time)
    if (!w) continue
    const [at, offset] = w
    // A forked session starts with a copy of its parent's records: same time, same ids.
    const e0 = rec(r.event)
    const key = [
      r.time,
      type,
      str(r.agentId),
      str(r.promptId),
      str(e0?.type),
      str(e0?.toolCallId),
    ].join('\0')
    if (!seen.first(key)) continue
    if (type === 'turn.prompt' || type === 'turn.steer') {
      if (!session.human || r.origin !== 'user') continue
      const text = inputText(r.input)
      if (typed(text)) ev({ kind: 'human', at, offset, text })
    } else if (type === 'context.append_loop_event') {
      const e = rec(r.event)
      if (e?.type === 'step.end') ev({ kind: 'reply', at, offset, model: str(e.model) || model })
      else if (e?.type === 'tool.call') {
        const name = str(e.name)
        if (name) ev({ kind: 'tool', at, offset, name })
      }
    } else if (type === 'turn.cancel') {
      if (r.reason === undefined || r.reason === 'user_cancelled')
        ev({ kind: 'interrupt', at, offset })
    } else if (type === 'plan_mode.enter') {
      session.plan = true
    }
  }
}

async function readLegacyWire(path: string, main: AgentSession, sub: AgentSession): Promise<void> {
  for await (const line of lines(path)) {
    if (SKIP_LEGACY.test(line)) continue
    const r = parseLine(line, reviver)
    const m = rec(r?.message)
    if (!r || !m) continue
    const w = when(r.timestamp)
    if (!w) continue
    const [at, offset] = w
    let type = str(m.type)
    let p = rec(m.payload) ?? {}
    let s = main
    if (type === 'SubagentEvent') {
      const inner = rec(p.event)
      type = str(inner?.type)
      p = rec(inner?.payload) ?? {}
      s = sub
    }
    switch (type) {
      case 'TurnBegin':
      case 'SteerInput': {
        if (s !== main) break
        const text = inputText(p.user_input)
        if (typed(text)) s.events.push({ kind: 'human', at, offset, text })
        break
      }
      case 'StepBegin':
        s.events.push({ kind: 'reply', at, offset, model: '' })
        break
      case 'ToolCall': {
        const name = str(rec(p.function)?.name)
        if (name) s.events.push({ kind: 'tool', at, offset, name })
        break
      }
      case 'StepInterrupted':
        if (s === main) s.events.push({ kind: 'interrupt', at, offset })
        break
      case 'StatusUpdate':
        if (p.plan_mode === true) s.plan = true
        break
    }
  }
}

export function kimiCodeRoot(ctx: CollectContext): string {
  return ctx.env.KIMI_CODE_HOME || join(ctx.home, '.kimi-code')
}

export function kimiLegacyRoot(ctx: CollectContext): string {
  return ctx.env.KIMI_SHARE_DIR || join(ctx.home, '.kimi')
}

export const kimiCode: AgentAdapter = {
  agent: AGENT.kimiCode,
  async read(ctx): Promise<AgentSourceData> {
    const sessions: AgentSession[] = []
    const ids = new Seen()
    const records = new Seen()
    const migrated = new Set<string>()
    const mk = (id: string, human: boolean): AgentSession => ({
      agent: AGENT.kimiCode,
      id,
      human,
      plan: false,
      events: [],
    })

    for (const bucket of await list(join(kimiCodeRoot(ctx), 'sessions'))) {
      if (!bucket.dir) continue
      for (const sd of await list(bucket.path)) {
        if (!sd.dir || !ids.first(sd.name)) continue
        try {
          const m = /^ses_(.+)$/.exec(sd.name)
          if (m?.[1]) migrated.add(m[1])
          const state = rec(await readJson(join(sd.path, 'state.json'), reviver))
          const cwd = str(state?.cwd) ?? str(state?.workDir)
          if (cwd) ctx.agentCwds.add(cwd)
          const agents = (await list(join(sd.path, 'agents'))).filter((a) => a.dir)
          if (agents.length === 0 && (await exists(join(sd.path, 'wire.jsonl')))) {
            const s = mk(sd.name, true)
            await readCodeWire(join(sd.path, 'wire.jsonl'), s, records, ctx.agentCwds)
            sessions.push(s)
          }
          for (const a of agents) {
            const main = a.name === 'main'
            const s = mk(main ? sd.name : `${sd.name}/${a.name}`, main)
            await readCodeWire(join(a.path, 'wire.jsonl'), s, records, ctx.agentCwds)
            sessions.push(s)
          }
        } catch {
          ctx.warn('other', 'Kimi Code sessions could not be read')
        }
      }
    }

    const legacy = kimiLegacyRoot(ctx)
    const cwdByBucket = new Map<string, string>()
    for (const wd of arr(rec(await readJson(join(legacy, 'kimi.json')))?.work_dirs)) {
      const path = str(rec(wd)?.path)
      if (!path) continue
      const md5 = createHash('md5').update(path, 'utf8').digest('hex')
      const kaos = str(rec(wd)?.kaos)
      cwdByBucket.set(md5, path)
      if (kaos) cwdByBucket.set(`${kaos}_${md5}`, path)
    }
    for (const bucket of await list(join(legacy, 'sessions'))) {
      if (!bucket.dir) continue
      let used = false
      for (const sd of await list(bucket.path)) {
        if (!sd.dir || migrated.has(sd.name) || !ids.first(`legacy:${sd.name}`)) continue
        try {
          const wire = join(sd.path, 'wire.jsonl')
          if (!(await exists(wire))) continue
          const main = mk(sd.name, true)
          const sub = mk(`${sd.name}/subagents`, false)
          const state = rec(await readJson(join(sd.path, 'state.json'), reviver))
          if (state?.plan_mode === true) main.plan = true
          await readLegacyWire(wire, main, sub)
          sessions.push(main)
          if (sub.events.length) sessions.push(sub)
          used = true
        } catch {
          ctx.warn('other', 'Kimi CLI sessions could not be read')
        }
      }
      const cwd = cwdByBucket.get(bucket.name)
      if (used && cwd) ctx.agentCwds.add(cwd)
    }
    return { sessions, history: [] }
  },
}
