// Grok Build adapter (xAI's official `grok`, xai-org/grok-build).
//
// Reads <grokHome>/sessions/<URL-encoded cwd>/<sessionId>/, where grokHome is $GROK_HOME or
// ~/.grok. A session dir has summary.json {info: {id, cwd}, session_kind?, parent_session_id?}
// and updates.jsonl, the authoritative ACP update log: one line per update {timestamp (unix s),
// method, params: {sessionId, update: {sessionUpdate, …}, _meta: {eventId, promptId}}}.
// The community grok-cli (superagent-ai) shares ~/.grok but keeps grok.db, which is not read.
//
// session_kind is absent for an interactive TUI session and one of headless (`grok -p`),
// subagent, subagent_resume, subagent_fork otherwise: those are non-human sessions.
//
// Human prompts: user_message_chunk updates (text parts, joined per promptIndex), minus host
// turns, synthetic prompts and bare slash commands. Replies: turn_completed
// usage.modelUsage[model].modelCalls API calls per model, stamped at the turn's end (the log has
// no per-call record with a model). Tools: tool_call updates, name from
// _meta["x.ai/tool"].name (the `title` is display text). Interrupt: turn_completed stop_reason
// 'cancelled'. Plan: a non-empty plan.md in the session dir, or the exit_plan_mode tool.
// Updates are deduplicated on eventId, prompts on (time, text), turns on prompt_id and tool
// calls on toolCallId, so a /fork copy of the history counts once.
//
// prompt_history.jsonl is not used: it also lists headless prompts, which are not the
// person's. Never read: tool inputs and outputs (rawInput, rawOutput, x.ai/tool input),
// thoughts, agent messages, background task output, titles and summaries, chat_history.jsonl,
// system prompts, tool definitions, signals.
//
// The xAI CLI sets GROK_AGENT=1 in every agent-spawned terminal.

import { stat } from 'node:fs/promises'
import { join } from 'node:path'

import { AGENT } from '../dicts'
import { lines, parseLine } from '../jsonl'
import type { CollectContext } from '../modules/types'
import type { AgentAdapter, AgentSession, AgentSourceData } from './types'
import { list, readJson, rec, Seen, str, when } from './util'

const SUMMARY_DROP = new Set([
  'generated_title',
  'session_summary',
  'last_turn_summary',
  'title',
  'agent_profile',
])

const UPDATE_DROP = new Set([
  'rawInput',
  'rawOutput',
  'input',
  'output',
  'locations',
  'command',
  'title',
  'description',
  'output_file',
  'task_snapshot',
  'tasks',
  'arguments',
  'runs',
])

const summaryReviver = (key: string, value: unknown): unknown =>
  SUMMARY_DROP.has(key) ? undefined : value
const updateReviver = (key: string, value: unknown): unknown =>
  UPDATE_DROP.has(key) ? undefined : value

/** Updates never needed, skipped before parsing (streamed model text, tool output, hooks). */
const SKIP =
  /"sessionUpdate":"(agent_thought_chunk|agent_message_chunk|tool_call_update|hook_execution|background_tasks|task_backgrounded|task_completed|session_recap|plan|available_commands_update)"/

/** A bare slash command (`/model`, `/clear foo`), not a path like /Users/x. */
const SLASH = /^\/[a-z][\w:-]*(\s|$)/i

interface Shared {
  sessions: Seen
  events: Seen
  prompts: Seen
  turns: Seen
  calls: Seen
  cwds: Set<string>
}

async function nonEmpty(path: string): Promise<boolean> {
  try {
    const s = await stat(path)
    return s.isFile() && s.size > 0
  } catch {
    return false
  }
}

async function readSession(
  dir: string,
  name: string,
  seen: Shared,
): Promise<AgentSession | undefined> {
  const summary = rec(await readJson(join(dir, 'summary.json'), summaryReviver))
  if (!summary) return undefined
  const info = rec(summary.info)
  const id = str(info?.id) ?? name
  if (!seen.sessions.first(id)) return undefined
  const cwd = str(info?.cwd)
  if (cwd) seen.cwds.add(cwd)
  const session: AgentSession = {
    agent: AGENT.grok,
    id,
    human: summary.session_kind == null,
    plan: await nonEmpty(join(dir, 'plan.md')),
    events: [],
  }
  let prompt:
    { index: unknown; ev: { kind: 'human'; at: number; offset: number; text: string } } | undefined
  for await (const line of lines(join(dir, 'updates.jsonl'))) {
    if (SKIP.test(line)) continue
    const r = parseLine(line, updateReviver)
    const params = rec(r?.params)
    const u = rec(params?.update)
    if (!r || !params || !u) continue
    const meta = rec(params._meta)
    if (!seen.events.first(str(meta?.eventId))) continue
    const w = when(r.timestamp)
    if (!w) continue
    const [at, offset] = w
    const kind = str(u.sessionUpdate)
    if (kind !== 'user_message_chunk') prompt = undefined
    if (kind === 'user_message_chunk') {
      const um = rec(u._meta)
      if (!session.human || um?.hostTurn === true || um?.syntheticPrompt === true) continue
      const c = rec(u.content)
      if (c?.type !== 'text' || typeof c.text !== 'string') continue
      const index = um?.promptIndex
      if (prompt && prompt.index === index) {
        prompt.ev.text += `\n${c.text}`
        continue
      }
      prompt = { index, ev: { kind: 'human', at, offset, text: c.text } }
      session.events.push(prompt.ev)
    } else if (kind === 'tool_call') {
      const tool = rec(rec(u._meta)?.['x.ai/tool'])
      const n = str(tool?.name)
      if (!n || !seen.calls.first(str(u.toolCallId))) continue
      session.events.push({ kind: 'tool', at, offset, name: n })
      if (n === 'exit_plan_mode') session.plan = true
    } else if (kind === 'turn_completed') {
      if (!seen.turns.first(str(u.prompt_id))) continue
      const usage = rec(u.usage)
      const perModel = rec(usage?.modelUsage)
      if (perModel && Object.keys(perModel).length) {
        for (const [model, m] of Object.entries(perModel)) {
          const n = Number(rec(m)?.modelCalls ?? 1)
          for (let i = 0; i < (Number.isFinite(n) ? n : 1); i++)
            session.events.push({ kind: 'reply', at, offset, model })
        }
      } else if (typeof usage?.modelCalls === 'number') {
        for (let i = 0; i < usage.modelCalls; i++)
          session.events.push({ kind: 'reply', at, offset, model: '' })
      }
      if (u.stop_reason === 'cancelled') session.events.push({ kind: 'interrupt', at, offset })
    }
  }
  // Drop bare slash commands and copies of prompts already counted (a /fork repeats history).
  session.events = session.events.filter(
    (e) =>
      e.kind !== 'human' ||
      (e.text.trim() !== '' &&
        !SLASH.test(e.text.trim()) &&
        seen.prompts.first(`${e.at}\0${e.text}`)),
  )
  return session
}

export function grokRoot(ctx: CollectContext): string {
  return ctx.env.GROK_HOME || join(ctx.home, '.grok')
}

export const grok: AgentAdapter = {
  agent: AGENT.grok,
  async read(ctx): Promise<AgentSourceData> {
    const seen: Shared = {
      sessions: new Seen(),
      events: new Seen(),
      prompts: new Seen(),
      turns: new Seen(),
      calls: new Seen(),
      cwds: ctx.agentCwds,
    }
    const sessions: AgentSession[] = []
    for (const project of await list(join(grokRoot(ctx), 'sessions'))) {
      if (!project.dir) continue
      for (const d of await list(project.path)) {
        if (!d.dir) continue
        try {
          const s = await readSession(d.path, d.name, seen)
          if (s) sessions.push(s)
        } catch {
          ctx.warn('other', 'Grok sessions could not be read')
        }
      }
    }
    return { sessions, history: [] }
  },
}
