// Amp adapter (Sourcegraph, closed source; format from third-party parsers, confidence M).
//
// Current Amp keeps threads server-side. Older builds (2025 to early 2026) cached full threads at
// <XDG data>/amp/threads/T-*.json, which this adapter reads: {id, created ms, env.initial.trees
// [{uri}], messages:[{role, content[], meta?.sentAt?, usage?:{model, timestamp}}]}.
// ~/.local/share/amp/history.jsonl has no timestamps, thread ids or models, so it is not read.
//
// Human prompts: role user with a text block and no tool_result. Replies: one per assistant
// message, model from usage.model. Tools: tool_use blocks, name only. Interrupt: a tool_result
// whose run.status is 'cancelled'. Times: user meta.sentAt, assistant usage.timestamp, else the
// last known time in the thread (else the thread's `created`).
//
// Never read: tool_use input, tool_result output, titles, the usage ledger. The JSON reviver
// reduces tool blocks to their name / cancel flag before anything sees them.

import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

import { AGENT } from '../dicts'
import type { AgentAdapter, AgentSession, AgentSourceData } from './types'
import { arr, list, readJson, rec, roots, Seen, str, when } from './util'

const DROP_KEYS = new Set(['input', 'output', 'title', 'usageLedger', 'thinking', 'signature'])

const reviver = (key: string, value: unknown): unknown => {
  if (DROP_KEYS.has(key)) return undefined
  const r = rec(value)
  if (r?.type === 'tool_use') return { type: 'tool_use', id: r.id, name: r.name }
  if (r?.type === 'tool_result')
    return { type: 'tool_result', cancelled: rec(r.run)?.status === 'cancelled' }
  return value
}

function cwdOf(thread: Record<string, unknown>): string | undefined {
  const trees = arr(rec(rec(thread.env)?.initial)?.trees)
  for (const t of trees) {
    const uri = str(rec(t)?.uri)
    if (!uri?.startsWith('file://')) continue
    try {
      return fileURLToPath(uri)
    } catch {
      continue
    }
  }
  return undefined
}

/** One Amp thread file as a session, or undefined when it is not a thread or a duplicate. */
export function ampSession(
  thread: Record<string, unknown>,
  ids: Seen,
  cwds: Set<string>,
): AgentSession | undefined {
  const id = str(thread.id)
  if (!id || !ids.first(id)) return undefined
  const cwd = cwdOf(thread)
  if (cwd) cwds.add(cwd)
  const session: AgentSession = { agent: AGENT.amp, id, human: true, plan: false, events: [] }
  let last = when(thread.created)
  for (const m of arr(thread.messages)) {
    const msg = rec(m)
    if (!msg) continue
    const content = arr(msg.content).map(rec)
    if (msg.role === 'user') {
      const t = when(rec(msg.meta)?.sentAt) ?? last
      if (!t) continue
      last = t
      const [at, offset] = t
      const results = content.filter((b) => b?.type === 'tool_result')
      if (results.some((b) => b?.cancelled === true)) {
        session.events.push({ kind: 'interrupt', at, offset })
      }
      if (results.length) continue
      const text = content
        .flatMap((b) => (b?.type === 'text' && typeof b.text === 'string' ? [b.text] : []))
        .join('\n')
      if (text.trim() !== '') session.events.push({ kind: 'human', at, offset, text })
    } else if (msg.role === 'assistant') {
      const usage = rec(msg.usage)
      const t = when(usage?.timestamp) ?? last
      if (!t) continue
      last = t
      const [at, offset] = t
      session.events.push({ kind: 'reply', at, offset, model: str(usage?.model) ?? '' })
      for (const b of content) {
        const name = b?.type === 'tool_use' ? str(b.name) : undefined
        if (name) session.events.push({ kind: 'tool', at, offset, name })
      }
    }
  }
  return session
}

export const amp: AgentAdapter = {
  agent: AGENT.amp,
  async read(ctx): Promise<AgentSourceData> {
    const sessions: AgentSession[] = []
    const ids = new Seen()
    for (const base of roots(ctx).data) {
      for (const f of await list(join(base, 'amp', 'threads'))) {
        if (!f.file || !/^T-.*\.json$/.test(f.name)) continue
        try {
          const thread = rec(await readJson(f.path, reviver))
          const s = thread && ampSession(thread, ids, ctx.agentCwds)
          if (s) sessions.push(s)
        } catch {
          ctx.warn('other', 'Amp threads could not be read')
        }
      }
    }
    return { sessions, history: [] }
  },
}
