// Factory Droid adapter (closed source; format from third-party parsers, confidence M).
//
// Reads ~/.factory/sessions/<cwd-slug>/<sessionUUID>.jsonl (all OSes; there is no documented env
// override). Records: session_start {cwd, callingSessionId?}, message {id, timestamp, message:
// {role, content[], modelId?, visibility?}}, agent_turn_outcome, and state records that are
// skipped. The session id is the file stem. A `<uuid>.settings.json` sidecar gives the session's
// model when an assistant message has no modelId; only its `model` key is read.
//
// Human prompts: role user with text blocks, excluding visibility llm_only (injected reminders),
// visibility user_only (UI notices), text that is only a <system-reminder>, and tool_result-only
// messages; leading <system-reminder> blocks inside a real prompt are stripped. Sessions started
// by another session's Task tool (callingSessionId) are subagents: human = false.
//
// Never read: tool_use input, tool_result content, titles, todo and compaction state, token
// usage. The JSON reviver reduces tool blocks to their type/id/name before anything sees them.

import { join } from 'node:path'

import { AGENT } from '../dicts'
import { lines, parseLine } from '../jsonl'
import type { AgentAdapter, AgentSession, AgentSourceData } from './types'
import { arr, list, readJson, rec, Seen, str, when } from './util'

/** Record types skipped without parsing. */
const SKIP_TYPES = /^\{"type":"(todo_state|compaction_state|session_end)"/

const DROP_KEYS = new Set(['input', 'title', 'tokenUsage', 'output', 'result'])

const reviver = (key: string, value: unknown): unknown => {
  if (DROP_KEYS.has(key)) return undefined
  const r = rec(value)
  if (r?.type === 'tool_result') return { type: 'tool_result' }
  if (r?.type === 'tool_use') return { type: 'tool_use', id: r.id, name: r.name }
  return value
}

const REMINDER = /^\s*<system-reminder>[\s\S]*?<\/system-reminder>\s*/
const INTERRUPTED = /^(cancel+ed|interrupted|aborted|user_?cancel+ed)$/i

/** The typed text of a Droid user message, or undefined. */
export function droidHumanText(msg: Record<string, unknown>): string | undefined {
  if (msg.role !== 'user') return undefined
  if (msg.visibility === 'llm_only' || msg.visibility === 'user_only') return undefined
  const content = msg.content
  const parts: string[] = []
  if (typeof content === 'string') parts.push(content)
  else {
    for (const b of arr(content)) {
      const r = rec(b)
      if (r?.type === 'tool_result') return undefined
      if (r?.type === 'text' && typeof r.text === 'string') parts.push(r.text)
    }
  }
  if (!parts.length) return undefined
  let text = parts.join('\n')
  while (REMINDER.test(text)) text = text.replace(REMINDER, '')
  return text.trim() === '' ? undefined : text
}

async function readSession(
  path: string,
  id: string,
  fallbackModel: string,
  seen: { messages: Seen; tools: Seen },
  cwds: Set<string>,
): Promise<AgentSession> {
  const session: AgentSession = {
    agent: AGENT.factoryDroid,
    id,
    human: true,
    plan: false,
    events: [],
  }
  let last: [number, number] | undefined
  for await (const line of lines(path)) {
    if (SKIP_TYPES.test(line)) continue
    const r = parseLine(line, reviver)
    if (!r) continue
    if (r.type === 'session_start') {
      const cwd = str(r.cwd)
      if (cwd) cwds.add(cwd)
      if (str(r.callingSessionId)) session.human = false
      continue
    }
    const t = when(r.timestamp) ?? last
    if (r.type === 'agent_turn_outcome') {
      const o = str(r.outcome) ?? str(r.status) ?? str(r.reason)
      if (t && o && INTERRUPTED.test(o))
        session.events.push({ kind: 'interrupt', at: t[0], offset: t[1] })
      continue
    }
    if (r.type !== 'message' || !t) continue
    last = t
    const [at, offset] = t
    if (!seen.messages.first(str(r.id) && `${id}/${str(r.id)}`)) continue
    const msg = rec(r.message)
    if (!msg) continue
    if (msg.role === 'user') {
      const text = session.human ? droidHumanText(msg) : undefined
      if (text !== undefined) session.events.push({ kind: 'human', at, offset, text })
    } else if (msg.role === 'assistant') {
      session.events.push({
        kind: 'reply',
        at,
        offset,
        model: str(msg.modelId) ?? fallbackModel,
      })
      for (const b of arr(msg.content)) {
        const blk = rec(b)
        if (blk?.type !== 'tool_use') continue
        const name = str(blk.name)
        if (!name || !seen.tools.first(str(blk.id))) continue
        session.events.push({ kind: 'tool', at, offset, name })
      }
    }
  }
  return session
}

export const factoryDroid: AgentAdapter = {
  agent: AGENT.factoryDroid,
  async read(ctx): Promise<AgentSourceData> {
    const sessions: AgentSession[] = []
    const ids = new Seen()
    const seen = { messages: new Seen(), tools: new Seen() }
    const root = join(ctx.home, '.factory', 'sessions')
    try {
      // Session files sit one level down (per-cwd slug); older builds wrote them flat.
      const dirs = [root, ...(await list(root)).filter((e) => e.dir).map((e) => e.path)]
      for (const dir of dirs) {
        for (const f of await list(dir)) {
          if (!f.file || !f.name.endsWith('.jsonl')) continue
          const id = f.name.slice(0, -6)
          if (!ids.first(id)) continue
          try {
            const settings = rec(
              await readJson(join(dir, `${id}.settings.json`), (k, v) =>
                k === '' || k === 'model' ? v : undefined,
              ),
            )
            sessions.push(
              await readSession(f.path, id, str(settings?.model) ?? '', seen, ctx.agentCwds),
            )
          } catch {
            ctx.warn('other', 'Factory Droid sessions could not be read')
          }
        }
      }
    } catch {
      ctx.warn('other', 'Factory Droid sessions could not be read')
    }
    return { sessions, history: [] }
  },
}
