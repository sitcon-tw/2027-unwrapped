// Pi coding agent adapter (badlogic/pi-mono).
//
// Reads <agentDir>/sessions/--<cwd>--/<ts>_<uuid>.jsonl, where agentDir is $PI_CODING_AGENT_DIR
// or ~/.pi/agent; $PI_CODING_AGENT_SESSION_DIR or settings.json `sessionDir` redirect the
// sessions to another (possibly flat) dir. Line 1 is a `session` header {id, cwd}; every other
// line is a tree entry {type, id, parentId, timestamp}. Branches inside one file are real
// history, so every entry counts. `/fork` copies earlier entries into a new file with the same
// entry ids, so entries are deduplicated on (id, timestamp) across files.
//
// Human prompts: message.role == 'user' (extension injections use custom_message / role custom,
// `!cmd` uses role bashExecution, so neither collides). A leading `<skill …>` expansion is
// stripped and bare slash commands (`/exit`) are dropped. Replies: role assistant, model from
// message.model (falling back to the last model_change). Tools: assistant toolCall blocks, name
// only. Interrupt: stopReason 'aborted'. Pi has no plan mode and no subagents.
//
// Never read: tool call arguments, tool results (role toolResult / bashExecution), thinking,
// custom extension state, compaction and branch summaries, session names. Those lines are
// skipped before parsing or reduced to their role by the JSON reviver.

import { join } from 'node:path'

import { AGENT } from '../dicts'
import { lines, parseLine } from '../jsonl'
import type { CollectContext } from '../modules/types'
import type { AgentAdapter, AgentSession, AgentSourceData } from './types'
import { arr, readJson, rec, Seen, str, walk, when } from './util'

/** Entry types skipped without parsing. */
const SKIP_TYPES =
  /^\{"type":"(custom|custom_message|compaction|branch_summary|session_info|label|context_edit|usage|thinking_level_change)"/

/** Message roles whose content is never needed (tool output, injected text). */
const DROP_ROLES = new Set([
  'toolResult',
  'bashExecution',
  'custom',
  'system',
  'branchSummary',
  'compactionSummary',
])

const DROP_KEYS = new Set([
  'arguments',
  'thinking',
  'thinkingSignature',
  'details',
  'data',
  'summary',
])

const reviver = (key: string, value: unknown): unknown => {
  if (DROP_KEYS.has(key)) return undefined
  const r = rec(value)
  if (r && typeof r.role === 'string' && DROP_ROLES.has(r.role)) return { role: r.role }
  return value
}

/** A leading skill expansion that `/skill:name args` writes into the prompt. */
const SKILL_BLOCK = /^\s*<skill\b[\s\S]*?<\/skill>\s*/
/** A bare slash command with no prompt text (`/exit`, `/model`). */
const BARE_SLASH = /^\s*\/[\w:-]+\s*$/

/** The typed text of a Pi user message, or undefined. */
export function piHumanText(content: unknown): string | undefined {
  let text: string | undefined
  if (typeof content === 'string') text = content
  else {
    const parts: string[] = []
    for (const b of arr(content)) {
      const r = rec(b)
      if (r?.type === 'text' && typeof r.text === 'string') parts.push(r.text)
    }
    if (parts.length) text = parts.join('\n')
  }
  if (text === undefined) return undefined
  text = text.replace(SKILL_BLOCK, '')
  if (text.trim() === '' || BARE_SLASH.test(text)) return undefined
  return text
}

async function sessionDirs(ctx: CollectContext): Promise<string[]> {
  const agentDir = ctx.env.PI_CODING_AGENT_DIR ?? join(ctx.home, '.pi', 'agent')
  const dirs = [join(agentDir, 'sessions')]
  if (ctx.env.PI_CODING_AGENT_SESSION_DIR) dirs.unshift(ctx.env.PI_CODING_AGENT_SESSION_DIR)
  const settings = rec(
    await readJson(join(agentDir, 'settings.json'), (k, v) =>
      k === '' || k === 'sessionDir' ? v : undefined,
    ),
  )
  const custom = str(settings?.sessionDir)
  if (custom) dirs.push(custom.startsWith('~/') ? join(ctx.home, custom.slice(2)) : custom)
  return [...new Set(dirs)]
}

async function readFile(
  path: string,
  sessionIds: Seen,
  entries: Seen,
  cwds: Set<string>,
): Promise<AgentSession | undefined> {
  const session: AgentSession = { agent: AGENT.pi, id: path, human: true, plan: false, events: [] }
  let model = ''
  let first = true
  for await (const line of lines(path)) {
    if (SKIP_TYPES.test(line)) continue
    const r = parseLine(line, reviver)
    if (!r) continue
    if (first && r.type === 'session') {
      first = false
      const id = str(r.id)
      if (!sessionIds.first(id)) return undefined
      if (id) session.id = id
      const cwd = str(r.cwd)
      if (cwd) cwds.add(cwd)
      continue
    }
    first = false
    const eid = str(r.id)
    const ts = str(r.timestamp)
    if (eid && !entries.first(`${eid}@${ts ?? ''}`)) continue
    if (r.type === 'model_change') {
      model = str(r.modelId) ?? model
      continue
    }
    if (r.type !== 'message') continue
    const msg = rec(r.message)
    if (!msg) continue
    const t = when(r.timestamp) ?? when(msg.timestamp)
    if (!t) continue
    const [at, offset] = t
    if (msg.role === 'user') {
      const text = piHumanText(msg.content)
      if (text !== undefined) session.events.push({ kind: 'human', at, offset, text })
    } else if (msg.role === 'assistant') {
      const m = str(msg.model) ?? model
      session.events.push({ kind: 'reply', at, offset, model: m })
      for (const b of arr(msg.content)) {
        const blk = rec(b)
        if (blk?.type !== 'toolCall') continue
        const name = str(blk.name)
        if (name) session.events.push({ kind: 'tool', at, offset, name })
      }
      if (msg.stopReason === 'aborted') session.events.push({ kind: 'interrupt', at, offset })
    }
  }
  return session
}

export const pi: AgentAdapter = {
  agent: AGENT.pi,
  async read(ctx): Promise<AgentSourceData> {
    const sessions: AgentSession[] = []
    const sessionIds = new Seen()
    const entries = new Seen()
    const files = new Seen()
    try {
      for (const dir of await sessionDirs(ctx)) {
        for (const f of await walk(dir, 1, (n) => n.endsWith('.jsonl'))) {
          if (!files.first(f)) continue
          try {
            const s = await readFile(f, sessionIds, entries, ctx.agentCwds)
            if (s) sessions.push(s)
          } catch {
            ctx.warn('other', 'Pi sessions could not be read')
          }
        }
      }
    } catch {
      ctx.warn('other', 'Pi sessions could not be read')
    }
    return { sessions, history: [] }
  },
}
