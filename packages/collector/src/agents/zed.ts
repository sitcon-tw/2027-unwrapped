// Zed agent panel adapter.
//
// Reads threads/threads.db in Zed's data dir: macOS ~/Library/Application Support/Zed, Linux
// $FLATPAK_XDG_DATA_HOME / $XDG_DATA_HOME / ~/.local/share + /zed, Windows %LOCALAPPDATA%\Zed.
// Table threads(id, updated_at RFC3339, data_type 'zstd'|'json', data, parent_id, folder_paths);
// `data` is the thread JSON (DbThread 0.3.0), zstd-compressed in current builds. zstd needs
// zlib.zstdDecompressSync (Node 22.15+); on older Node, zstd rows are skipped with one warning.
//
// messages[] is an externally tagged enum: {User:{id, content:[{Text}|{Mention}|{Image}]}},
// {Agent:{content:[{Text}|{Thinking}|{ToolUse:{name,…}}], tool_results}}, 'Resume',
// {Compaction}. Human = a User message's Text parts (Mentions are attached context). One reply
// per Agent message, model = the thread's `model.model` (Zed keeps only the last model used).
// Tools = ToolUse names. Interrupt = a tool result "Tool canceled by user". There are no
// per-message timestamps: every event gets the thread's updated_at. Subagent threads (parent_id
// or subagent_context) are human: false. cwd = folder_paths (newline-separated), else the
// initial snapshot's worktree paths. Legacy agent-1 threads (messages with role/segments/
// tool_uses) are read the same way.
//
// Never read: the summary column, titles, detailed summaries, tool inputs/outputs (the reviver
// drops them; a tool result keeps only a canceled flag), thinking, git state and diffs, drafts.

import * as zlib from 'node:zlib'
import { join } from 'node:path'

import { AGENT } from '../dicts'
import type { CollectContext } from '../modules/types'
import { openDb, text } from '../sqlite'
import { real, sqliteBackend } from './db-util'
import type { AgentAdapter, AgentSession, AgentSourceData } from './types'
import { arr, exists, rec, roots, Seen, str, when, type Rec } from './util'

const CANCELED = 'Tool canceled by user'

const FORBIDDEN = new Set([
  'title',
  'summary',
  'detailed_summary',
  'raw_input',
  'input',
  'output',
  'Thinking',
  'RedactedThinking',
  'reasoning_details',
  'signature',
  'git_state',
  'draft_prompt',
  'sandbox_grants',
  'request_token_usage',
  'Mention',
  'Image',
  'creases',
  'context',
  'Compaction',
])

function reviver(key: string, value: unknown): unknown {
  if (FORBIDDEN.has(key)) return undefined
  // A tool result's content becomes a canceled flag; User/Agent content arrays pass through.
  if (key === 'content' && value !== null && typeof value === 'object' && !Array.isArray(value)) {
    const t = (value as Rec).Text
    return { canceled: t === CANCELED }
  }
  if (key === 'content' && typeof value === 'string') return { canceled: value === CANCELED }
  return value
}

type Zstd = (b: Uint8Array) => Buffer
const zstd = (zlib as unknown as { zstdDecompressSync?: Zstd }).zstdDecompressSync

/** Candidate threads.db paths, every OS. */
function dbPaths(ctx: CollectContext): string[] {
  const e = ctx.env
  const out = new Set<string>()
  out.add(join(ctx.home, 'Library', 'Application Support', 'Zed', 'threads', 'threads.db'))
  for (const d of [e.FLATPAK_XDG_DATA_HOME, ...roots(ctx).data])
    if (d) out.add(join(d, 'zed', 'threads', 'threads.db'))
  for (const d of [e.LOCALAPPDATA, join(ctx.home, 'AppData', 'Local')])
    if (d) out.add(join(d, 'Zed', 'threads', 'threads.db'))
  return [...out]
}

/** Zed writes RFC3339 with +00:00 meaning UTC storage, not the person's zone. */
function stamp(v: string): [number, number] | undefined {
  return when(v.replace(/\+00:00$/, 'Z'))
}

function thread(
  ctx: CollectContext,
  id: string,
  t: [number, number],
  j: Rec,
  parent: string,
  folders: string,
): AgentSession {
  const [at, offset] = t
  const s: AgentSession = {
    agent: AGENT.zed,
    id,
    human: !parent && !rec(j.subagent_context),
    plan: false,
    events: [],
  }
  const dirs = folders.split('\n').filter(Boolean)
  if (!dirs.length)
    for (const w of arr(rec(j.initial_project_snapshot)?.worktree_snapshots)) {
      const p = str(rec(w)?.worktree_path)
      if (p) dirs.push(p)
    }
  for (const d of dirs) ctx.agentCwds.add(d)
  const model = str(rec(j.model)?.model) ?? ''
  for (const raw of arr(j.messages)) {
    const m = rec(raw)
    if (!m) continue
    const user = rec(m.User)
    const agent = rec(m.Agent)
    if (user || m.role === 'user') {
      if (!s.human || m.is_hidden === true) continue
      const parts = user
        ? arr(user.content).map((p) => str(rec(p)?.Text))
        : arr(m.segments).map((p) => (rec(p)?.type === 'text' ? str(rec(p)?.text) : undefined))
      const tx = parts
        .filter((x): x is string => !!x)
        .join('\n')
        .trim()
      if (tx) s.events.push({ kind: 'human', at, offset, text: tx })
    } else if (agent || m.role === 'assistant') {
      s.events.push({ kind: 'reply', at, offset, model })
      const uses = agent
        ? arr(agent.content).map((p) => str(rec(rec(p)?.ToolUse)?.name))
        : arr(m.tool_uses).map((u) => str(rec(u)?.name))
      for (const name of uses) if (name) s.events.push({ kind: 'tool', at, offset, name })
      const results = agent ? Object.values(rec(agent.tool_results) ?? {}) : arr(m.tool_results)
      if (results.some((r) => rec(rec(r)?.content)?.canceled === true))
        s.events.push({ kind: 'interrupt', at, offset })
    }
  }
  return s
}

export const zed: AgentAdapter = {
  agent: AGENT.zed,
  async read(ctx): Promise<AgentSourceData> {
    const sessions: AgentSession[] = []
    const ids = new Seen()
    const dbs = new Seen()
    let noZstd = false
    try {
      for (const p of dbPaths(ctx)) {
        if (!(await exists(p)) || !dbs.first(await real(p))) continue
        const db = await openDb(p, sqliteBackend(ctx))
        if (!db) {
          ctx.warn('other', 'Zed threads could not be read')
          continue
        }
        try {
          for (const r of db.rows({
            table: 'threads',
            columns: ['id', 'updated_at', 'data_type', 'data', 'parent_id', 'folder_paths'],
          })) {
            const id = text(r.id)
            if (!id || !ids.first(id)) continue
            const t = stamp(text(r.updated_at))
            if (!t) continue
            const raw = r.data
            if (!(raw instanceof Uint8Array) && typeof raw !== 'string') continue
            let body: string
            if (text(r.data_type) === 'zstd') {
              if (!zstd) {
                noZstd = true
                continue
              }
              try {
                body = zstd(typeof raw === 'string' ? Buffer.from(raw, 'latin1') : raw).toString(
                  'utf8',
                )
              } catch {
                continue
              }
            } else body = text(raw)
            let j: Rec | undefined
            try {
              j = rec(JSON.parse(body, reviver))
            } catch {
              continue
            }
            if (j) sessions.push(thread(ctx, id, t, j, text(r.parent_id), text(r.folder_paths)))
          }
        } catch {
          ctx.warn('other', 'Zed threads could not be read')
        } finally {
          db.close()
        }
      }
    } catch {
      ctx.warn('other', 'Zed threads could not be read')
    }
    if (noZstd) ctx.warn('other', 'Zed threads need Node 22.15 or newer to read')
    return { sessions, history: [] }
  },
}
