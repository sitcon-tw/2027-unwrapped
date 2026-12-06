// Amazon Q Developer CLI and Kiro CLI adapters (Kiro CLI is Q's successor and keeps its format).
//
// Amazon Q: <local data>/amazon-q/data.sqlite3 (~/Library/Application Support on macOS,
// ~/.local/share on Linux, %LOCALAPPDATA% on Windows), table conversations(key = cwd, value =
// ConversationState JSON). Only the latest conversation per cwd is kept by Q itself.
// Kiro CLI: <local data>/kiro-cli/data.sqlite3 (and ~/.kiro/sessions/data.sqlite3), table
// conversations_v2(key = cwd, conversation_id, value, updated_at); a conversation stored under
// several keys is read once, from its newest row. Newer Kiro builds also write JSONL under
// ~/.kiro/sessions in two layouts:
//   legacy  <root>[/cli]/<id>.jsonl + <id>.json {session_id, cwd, created_at, updated_at},
//           lines {kind: Prompt|AssistantMessage|ToolResults, data} (no per-line timestamps:
//           events use the sidecar created_at, else the file's mtime);
//   current <root>[/<workspace>]/sess_<id>/messages.jsonl + session.json {workspacePaths},
//           lines {timestamp, payload: {type: user|assistant|tool_call|tool_result|...}};
//           sub-executions/<id>.jsonl beside it are subagent transcripts (human false).
// Sessions are deduplicated on conversation/session id across the DB and JSONL.
//
// ConversationState.history entries are {user, assistant, request_metadata} (older builds:
// [user, assistant] pairs). Human prompt: user.content.Prompt.prompt, or the prompt typed after
// cancelling tool uses (CancelledToolUses.prompt, which also counts as an interrupt). Q and
// Kiro run slash commands in the client without storing them as prompts. Reply: each assistant
// entry, model = request_metadata.model_id || model_info.model_id. Tools: ToolUse.tool_uses[].name
// (or request_metadata.tool_use_ids_and_names).
//
// Never read: tool args and results, environment variables, additional context, images,
// transcript, summaries, titles; the auth/state tables of data.sqlite3 are never selected.

import { stat } from 'node:fs/promises'
import { basename, join } from 'node:path'

import { AGENT } from '../dicts'
import { lines, parseLine } from '../jsonl'
import type { CollectContext } from '../modules/types'
import { num, openDb, text } from '../sqlite'
import { parseJson, sqliteBackend, whenSql } from './db-util'
import type { AgentAdapter, AgentSession, AgentSourceData } from './types'
import { arr, exists, list, readJson, rec, roots, Seen, str, when, type Rec } from './util'

const FORBIDDEN = new Set([
  'args',
  'input',
  'arguments',
  'tool_use_results',
  'environment_variables',
  'additional_context',
  'images',
  'transcript',
  'latest_summary',
  'tools',
  'context_manager',
  'file_line_tracker',
  'checkpoint_manager',
  'title',
  'response',
  'errorMessage',
  'explanation',
  'prompt_hint',
])
const reviver = (key: string, value: unknown): unknown => {
  if (key === 'ToolUseResults') return true
  return FORBIDDEN.has(key) ? undefined : value
}

/** Events of one ConversationState. */
function conversation(
  agent: number,
  id: string,
  v: Rec,
  cwdKey: string,
  fallback: [number, number] | undefined,
  ctx: CollectContext,
): AgentSession {
  const s: AgentSession = { agent, id, human: true, plan: false, events: [] }
  if (cwdKey) ctx.agentCwds.add(cwdKey)
  const defModel = str(rec(v.model_info)?.model_id) ?? ''
  for (const entry of arr(v.history)) {
    let user: Rec | undefined, assistant: Rec | undefined, meta: Rec | undefined
    if (Array.isArray(entry)) {
      user = rec(entry[0])
      assistant = rec(entry[1])
    } else {
      const e = rec(entry)
      user = rec(e?.user)
      assistant = rec(e?.assistant)
      meta = rec(e?.request_metadata)
    }
    const cwd = str(rec(rec(user?.env_context)?.env_state)?.current_working_directory)
    if (cwd) ctx.agentCwds.add(cwd)
    const ut = when(user?.timestamp) ?? when(meta?.request_start_timestamp_ms) ?? fallback
    const content = rec(user?.content)
    if (ut && content) {
      const [at, offset] = ut
      const cancelled = rec(content.CancelledToolUses)
      if (cancelled) s.events.push({ kind: 'interrupt', at, offset })
      const prompt = str(rec(content.Prompt)?.prompt) ?? str(cancelled?.prompt)
      if (prompt) s.events.push({ kind: 'human', at, offset, text: prompt })
    }
    if (!assistant) continue
    const rt = when(meta?.stream_end_timestamp_ms) ?? when(meta?.request_start_timestamp_ms) ?? ut
    if (!rt) continue
    const [at, offset] = rt
    s.events.push({ kind: 'reply', at, offset, model: str(meta?.model_id) || defModel })
    const uses = arr(rec(assistant.ToolUse)?.tool_uses)
    const names = uses.length
      ? uses.map((u) => str(rec(u)?.name))
      : arr(meta?.tool_use_ids_and_names).map((p) => str(arr(p)[1]))
    for (const name of names) if (name) s.events.push({ kind: 'tool', at, offset, name })
  }
  return s
}

async function readDb(
  ctx: CollectContext,
  agent: number,
  path: string,
  seen: Seen,
  out: AgentSession[],
  label: string,
): Promise<void> {
  const db = await openDb(path, sqliteBackend(ctx))
  if (!db) return
  try {
    // conversations_v2: newest row per conversation id.
    if (db.hasTable('conversations_v2')) {
      const best = new Map<string, { key: string; value: string; updated: number }>()
      for (const r of db.rows({
        table: 'conversations_v2',
        columns: ['key', 'conversation_id', 'value', 'updated_at'],
      })) {
        const id = text(r.conversation_id)
        if (!id) continue
        const u = r.updated_at
        const updated = whenSql(typeof u === 'string' ? u : num(u))?.[0] ?? 0
        const cur = best.get(id)
        if (!cur || updated > cur.updated)
          best.set(id, { key: text(r.key), value: text(r.value), updated })
      }
      for (const [id, b] of best) {
        if (!seen.first(id)) continue
        const v = rec(parseJson(b.value, reviver))
        if (v) out.push(conversation(agent, id, v, b.key, when(b.updated || undefined), ctx))
      }
    }
    if (db.hasTable('conversations')) {
      for (const r of db.rows({ table: 'conversations', columns: ['key', 'value'] })) {
        const v = rec(parseJson(r.value, reviver))
        const id = str(v?.conversation_id) ?? text(r.key)
        if (!v || !seen.first(id)) continue
        out.push(conversation(agent, id, v, text(r.key), undefined, ctx))
      }
    }
  } catch {
    ctx.warn('other', `${label} sessions could not be read`)
  } finally {
    db.close()
  }
}

async function mtime(path: string): Promise<[number, number] | undefined> {
  try {
    return when((await stat(path)).mtimeMs)
  } catch {
    return undefined
  }
}

/** Legacy Kiro JSONL: <id>.jsonl + <id>.json sidecar, lines {kind, data}. */
async function readLegacy(
  ctx: CollectContext,
  path: string,
  seen: Seen,
  out: AgentSession[],
): Promise<void> {
  const meta = rec(await readJson(path.slice(0, -6) + '.json', reviver))
  const id = str(meta?.session_id) ?? basename(path, '.jsonl')
  if (!seen.first(id)) return
  const cwd = str(meta?.cwd)
  if (cwd) ctx.agentCwds.add(cwd)
  const t = when(meta?.created_at) ?? (await mtime(path))
  const s: AgentSession = { agent: AGENT.kiro, id, human: true, plan: false, events: [] }
  if (!t) return
  const [at, offset] = t
  for await (const line of lines(path)) {
    if (/^\{"kind":"ToolResults"/.test(line)) continue
    const r = parseLine(line, reviver)
    const blocks = arr(rec(r?.data)?.content).map(rec)
    if (r?.kind === 'Prompt') {
      const texts = blocks.flatMap((b) => (b?.kind === 'text' && str(b.data) ? [str(b.data)!] : []))
      if (texts.length) s.events.push({ kind: 'human', at, offset, text: texts.join('\n') })
    } else if (r?.kind === 'AssistantMessage') {
      s.events.push({ kind: 'reply', at, offset, model: '' })
      for (const b of blocks) {
        const name = b?.kind === 'toolUse' ? str(rec(b.data)?.name) : undefined
        if (name) s.events.push({ kind: 'tool', at, offset, name })
      }
    }
  }
  out.push(s)
}

/** A tool_result payload is reduced to its type while parsing. */
const currentReviver = (key: string, value: unknown): unknown => {
  if (key === 'payload' && rec(value)?.type === 'tool_result') return { type: 'tool_result' }
  return reviver(key, value)
}

/** Current Kiro JSONL: sess_<id>/messages.jsonl, lines {timestamp, payload}. */
async function readCurrent(
  ctx: CollectContext,
  path: string,
  id: string,
  human: boolean,
  seen: Seen,
  out: AgentSession[],
): Promise<void> {
  if (!seen.first(id)) return
  const s: AgentSession = { agent: AGENT.kiro, id, human, plan: false, events: [] }
  for await (const line of lines(path)) {
    const r = parseLine(line, currentReviver)
    const p = rec(r?.payload)
    const t = when(r?.timestamp)
    if (!p || !t) continue
    const [at, offset] = t
    if (p.type === 'user') {
      const tx = str(p.content)?.trim()
      if (human && tx) s.events.push({ kind: 'human', at, offset, text: str(p.content)! })
    } else if (p.type === 'assistant') {
      s.events.push({ kind: 'reply', at, offset, model: str(p.reasoningModelId) ?? '' })
    } else if (p.type === 'tool_call') {
      const name = str(p.toolName)
      if (name) s.events.push({ kind: 'tool', at, offset, name })
    }
  }
  out.push(s)
}

async function readSessionDir(
  ctx: CollectContext,
  dir: string,
  name: string,
  seen: Seen,
  out: AgentSession[],
): Promise<void> {
  const side = rec(await readJson(join(dir, 'session.json'), reviver))
  const ws = str(arr(side?.workspacePaths)[0])
  if (ws) ctx.agentCwds.add(ws)
  const id = name.slice('sess_'.length)
  await readCurrent(ctx, join(dir, 'messages.jsonl'), id, true, seen, out)
  for (const e of await list(join(dir, 'sub-executions'))) {
    if (e.file && e.name.endsWith('.jsonl'))
      await readCurrent(ctx, e.path, basename(e.name, '.jsonl'), false, seen, out)
  }
}

async function readKiroJsonl(
  ctx: CollectContext,
  root: string,
  seen: Seen,
  out: AgentSession[],
): Promise<void> {
  for (const e of await list(root)) {
    if (e.file && e.name.endsWith('.jsonl')) await readLegacy(ctx, e.path, seen, out)
    else if (e.dir && e.name.startsWith('sess_'))
      await readSessionDir(ctx, e.path, e.name, seen, out)
    else if (e.dir && e.name === 'cli') {
      for (const c of await list(e.path))
        if (c.file && c.name.endsWith('.jsonl')) await readLegacy(ctx, c.path, seen, out)
    } else if (e.dir && e.name !== '.history' && e.name !== 'snapshots') {
      for (const c of await list(e.path))
        if (c.dir && c.name.startsWith('sess_'))
          await readSessionDir(ctx, c.path, c.name, seen, out)
    }
  }
}

export const amazonQ: AgentAdapter = {
  agent: AGENT.amazonQ,
  async read(ctx): Promise<AgentSourceData> {
    const out: AgentSession[] = []
    const seen = new Seen()
    for (const d of roots(ctx).local) {
      const p = join(d, 'amazon-q', 'data.sqlite3')
      if (await exists(p)) await readDb(ctx, AGENT.amazonQ, p, seen, out, 'Amazon Q')
    }
    return { sessions: out, history: [] }
  },
}

export const kiroCli: AgentAdapter = {
  agent: AGENT.kiro,
  async read(ctx): Promise<AgentSourceData> {
    const out: AgentSession[] = []
    const seen = new Seen()
    const sessionsRoot = join(ctx.home, '.kiro', 'sessions')
    const dbs = [
      ...roots(ctx).local.map((d) => join(d, 'kiro-cli', 'data.sqlite3')),
      join(sessionsRoot, 'data.sqlite3'),
    ]
    for (const p of [...new Set(dbs)]) {
      if (await exists(p)) await readDb(ctx, AGENT.kiro, p, seen, out, 'Kiro')
    }
    try {
      await readKiroJsonl(ctx, sessionsRoot, seen, out)
    } catch {
      ctx.warn('other', 'Kiro sessions could not be read')
    }
    return { sessions: out, history: [] }
  },
}
