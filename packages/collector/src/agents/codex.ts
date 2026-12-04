// Codex adapter (PLAN-impl 2.2).
//
// Reads sessions/YYYY/MM/DD/rollout-*.jsonl and archived_sessions/*.jsonl. Only threads with
// thread_source in {user, null} are human sessions; subagent and review threads count tool calls
// only. Human turns come from event_msg task_started (deduplicated by turn_id), their text from
// the following event_msg user_message. The model comes from turn_context, plan mode from
// collaboration_mode.mode == 'plan', interrupts from turn_aborted.

import { readdir } from 'node:fs/promises'
import { join } from 'node:path'

import { AGENT } from '../dicts'
import { lines, parseLine } from '../jsonl'
import type { CollectContext } from '../modules/types'
import { machineOffset, toEpoch } from '../time'
import type { AgentAdapter, AgentSession, AgentSourceData } from './types'

type Rec = Record<string, unknown>

async function rollouts(dir: string, depth: number, out: string[]): Promise<void> {
  let entries
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const e of entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    const p = join(dir, e.name)
    if (e.isDirectory() && depth > 0) await rollouts(p, depth - 1, out)
    else if (e.isFile() && e.name.startsWith('rollout-') && e.name.endsWith('.jsonl')) out.push(p)
  }
}

interface Seen {
  sessions: Set<string>
  turns: Set<string>
  aborted: Set<string>
  replies: Set<string>
  calls: Set<string>
}

async function readRollout(
  path: string,
  seen: Seen,
  cwds: Set<string>,
): Promise<AgentSession | undefined> {
  const session: AgentSession = {
    agent: AGENT.codex,
    id: path,
    human: true,
    plan: false,
    events: [],
  }
  let model = ''
  let pending: { kind: 'human'; at: number; offset: number; text: string } | undefined
  let first = true
  for await (const line of lines(path)) {
    const r = parseLine(line)
    if (!r) continue
    const p = (r.payload && typeof r.payload === 'object' ? r.payload : {}) as Rec
    const at = toEpoch(r.timestamp) ?? toEpoch(p.timestamp)
    if (r.type === 'session_meta') {
      const id = typeof p.id === 'string' ? p.id : path
      if (first && seen.sessions.has(id)) return undefined // same thread in sessions/ and archived_sessions/
      seen.sessions.add(id)
      session.id = id
      const src = p.thread_source
      session.human = src === undefined || src === null || src === 'user'
      if (typeof p.cwd === 'string') cwds.add(p.cwd)
      first = false
      continue
    }
    first = false
    if (at === undefined) continue
    const offset = machineOffset(at)
    if (r.type === 'turn_context') {
      if (typeof p.model === 'string') model = p.model
      const cm = p.collaboration_mode as Rec | undefined
      if (cm && cm.mode === 'plan') session.plan = true
      if (typeof p.cwd === 'string') cwds.add(p.cwd)
      continue
    }
    if (r.type === 'event_msg') {
      const t = p.type
      const turn = typeof p.turn_id === 'string' ? p.turn_id : undefined
      if (t === 'task_started') {
        if (p.collaboration_mode_kind === 'plan') session.plan = true
        if (!session.human || p.turn_attribution != null) continue
        if (turn) {
          if (seen.turns.has(turn)) continue
          seen.turns.add(turn)
        }
        pending = { kind: 'human', at, offset, text: '' }
        session.events.push(pending)
      } else if (t === 'user_message') {
        if (pending && pending.text === '' && typeof p.message === 'string')
          pending.text = p.message
      } else if (t === 'turn_aborted') {
        if (turn) {
          if (seen.aborted.has(turn)) continue
          seen.aborted.add(turn)
        }
        if (p.reason === undefined || p.reason === 'interrupted')
          session.events.push({ kind: 'interrupt', at, offset })
      }
      continue
    }
    if (r.type === 'response_item') {
      const t = p.type
      if (t === 'message' && p.role === 'assistant') {
        const id = typeof p.id === 'string' ? p.id : undefined
        if (id) {
          if (seen.replies.has(id)) continue
          seen.replies.add(id)
        }
        session.events.push({ kind: 'reply', at, offset, model })
      } else if (t === 'function_call' || t === 'custom_tool_call' || t === 'local_shell_call') {
        const id = typeof p.call_id === 'string' ? p.call_id : undefined
        if (id) {
          if (seen.calls.has(id)) continue
          seen.calls.add(id)
        }
        const name =
          typeof p.name === 'string' ? p.name : t === 'local_shell_call' ? 'local_shell' : ''
        if (name) session.events.push({ kind: 'tool', at, offset, name })
      }
    }
  }
  return session
}

export function codexRoot(ctx: CollectContext): string {
  return ctx.env.CODEX_HOME ?? join(ctx.home, '.codex')
}

export const codex: AgentAdapter = {
  agent: AGENT.codex,
  async read(ctx): Promise<AgentSourceData> {
    const root = codexRoot(ctx)
    const files: string[] = []
    await rollouts(join(root, 'sessions'), 3, files)
    await rollouts(join(root, 'archived_sessions'), 0, files)
    const seen: Seen = {
      sessions: new Set(),
      turns: new Set(),
      aborted: new Set(),
      replies: new Set(),
      calls: new Set(),
    }
    const sessions: AgentSession[] = []
    for (const f of files) {
      try {
        const s = await readRollout(f, seen, ctx.agentCwds)
        if (s) sessions.push(s)
      } catch {
        ctx.warn('codex', 'a session could not be read')
      }
    }
    return { sessions, history: [] }
  },
}
