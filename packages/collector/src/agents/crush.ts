// Crush adapter (charmbracelet/crush).
//
// Crush keeps one SQLite database per project, <project>/.crush/crush.db, and lists the
// projects in projects.json beside its global data ($CRUSH_GLOBAL_DATA, $XDG_DATA_HOME/crush,
// ~/.local/share/crush, %LOCALAPPDATA%\crush): {"projects":[{path, data_dir, last_accessed}]}.
// Every data_dir/crush.db is read once (deduplicated by real path), plus $CRUSH_DATA_DIR. The
// project path is the session cwd (the DB stores none).
//
// sessions(id, parent_session_id): sessions with a parent are subagent (task) sessions, human
// false; title-* sessions are title generation and skipped. messages(role, parts JSON, model,
// created_at seconds, is_summary_message): a prompt is a user message with no shell_command or
// sub_agent_report part (Crush's own Message.IsPrompt), not a summary, text parts not hidden.
// Replies: assistant messages with `model`; tools: tool_call part names; interrupts: finish
// reason 'canceled'. Plan mode is not stored per message, so `plan` stays false. Crush expands
// custom commands before storing them, so there is no bare slash form to filter.
//
// Never read: session titles, tool messages (role 'tool' rows are skipped before parsing),
// tool_call input, shell commands and output, binary/image data, sub-agent reports, and the
// files/read_files tables.

import { join } from 'node:path'

import { AGENT } from '../dicts'
import type { CollectContext } from '../modules/types'
import { num, openDb, text } from '../sqlite'
import { parseJson, real, sqliteBackend } from './db-util'
import type { AgentAdapter, AgentSession, AgentSourceData } from './types'
import { arr, readJson, rec, Seen, str, when } from './util'

const FORBIDDEN = new Set([
  'input',
  'output',
  'content',
  'command',
  'metadata',
  'url',
  'arguments',
  'args',
  'result',
  'report',
  'path',
])
/** `data` holds every part's payload, so it is dropped only where it is a string (binary data). */
const reviver = (key: string, value: unknown): unknown =>
  FORBIDDEN.has(key) || (key === 'data' && typeof value === 'string') ? undefined : value

function globalDirs(ctx: CollectContext): string[] {
  const e = ctx.env
  const h = ctx.home
  const xs = [
    e.CRUSH_GLOBAL_DATA,
    e.XDG_DATA_HOME && join(e.XDG_DATA_HOME, 'crush'),
    join(h, '.local', 'share', 'crush'),
    e.LOCALAPPDATA && join(e.LOCALAPPDATA, 'crush'),
    join(h, 'AppData', 'Local', 'crush'),
  ]
  return [...new Set(xs.filter((x): x is string => !!x))]
}

/** [data dir, project path] pairs from every projects.json. */
async function projects(ctx: CollectContext): Promise<[string, string | undefined][]> {
  const out: [string, string | undefined][] = []
  for (const d of globalDirs(ctx)) {
    const j = rec(await readJson(join(d, 'projects.json')))
    for (const p of arr(j?.projects)) {
      const r = rec(p)
      const dir = str(r?.data_dir) ?? (str(r?.path) && join(str(r?.path)!, '.crush'))
      if (dir) out.push([dir, str(r?.path)])
    }
  }
  // Last, so a project listed in projects.json keeps its cwd.
  if (ctx.env.CRUSH_DATA_DIR) out.push([ctx.env.CRUSH_DATA_DIR, undefined])
  return out
}

async function readDb(
  ctx: CollectContext,
  path: string,
  cwd: string | undefined,
  seen: Seen,
  out: AgentSession[],
): Promise<void> {
  const db = await openDb(path, sqliteBackend(ctx))
  if (!db) return
  try {
    if (!db.hasTable('sessions') || !db.hasTable('messages')) return
    if (cwd) ctx.agentCwds.add(cwd)
    const sessions = new Map<string, AgentSession>()
    for (const r of db.rows({ table: 'sessions', columns: ['id', 'parent_session_id'] })) {
      const id = text(r.id)
      if (!id || id.startsWith('title-') || !seen.first(id)) continue
      sessions.set(id, {
        agent: AGENT.crush,
        id,
        human: !text(r.parent_session_id),
        plan: false,
        events: [],
      })
    }
    const rows: {
      sid: string
      role: string
      at: number
      i: number
      parts: unknown
      model: string
      summary: boolean
    }[] = []
    let i = 0
    for (const r of db.rows({
      table: 'messages',
      columns: ['session_id', 'role', 'parts', 'model', 'created_at', 'is_summary_message'],
    })) {
      const sid = text(r.session_id)
      const role = text(r.role)
      if (!sessions.has(sid) || (role !== 'user' && role !== 'assistant')) continue
      const at = num(r.created_at)
      if (at === undefined) continue
      rows.push({
        sid,
        role,
        at,
        i: i++,
        parts: parseJson(r.parts, reviver),
        model: text(r.model),
        summary: num(r.is_summary_message) === 1,
      })
    }
    rows.sort((a, b) => a.at - b.at || a.i - b.i)
    for (const m of rows) {
      const s = sessions.get(m.sid)!
      const t = when(m.at)
      if (!t) continue
      const [at, offset] = t
      const parts = arr(m.parts)
        .map(rec)
        .filter((p) => !!p)
      if (m.role === 'user') {
        if (!s.human || m.summary) continue
        if (parts.some((p) => p.type === 'shell_command' || p.type === 'sub_agent_report')) continue
        const texts: string[] = []
        for (const p of parts) {
          const d = rec(p.data)
          if (p.type !== 'text' || !d || d.hidden === true) continue
          const tx = str(d.text)
          if (tx) texts.push(tx)
        }
        if (texts.length) s.events.push({ kind: 'human', at, offset, text: texts.join('\n') })
        continue
      }
      s.events.push({ kind: 'reply', at, offset, model: m.model })
      for (const p of parts) {
        const d = rec(p.data)
        if (!d) continue
        if (p.type === 'tool_call') {
          const name = str(d.name)
          const pt = when(d.started_at_ms) ?? t
          if (name) s.events.push({ kind: 'tool', at: pt[0], offset: pt[1], name })
        } else if (p.type === 'finish' && d.reason === 'canceled') {
          const ft = when(d.time) ?? t
          s.events.push({ kind: 'interrupt', at: ft[0], offset: ft[1] })
        }
      }
    }
    out.push(...sessions.values())
  } catch {
    ctx.warn('other', 'Crush sessions could not be read')
  } finally {
    db.close()
  }
}

export const crush: AgentAdapter = {
  agent: AGENT.crush,
  async read(ctx): Promise<AgentSourceData> {
    const out: AgentSession[] = []
    try {
      const seenDb = new Seen()
      const seen = new Seen()
      for (const [dir, cwd] of await projects(ctx)) {
        const p = join(dir, 'crush.db')
        if (!seenDb.first(await real(p))) continue
        await readDb(ctx, p, cwd, seen, out)
      }
    } catch {
      ctx.warn('other', 'Crush sessions could not be read')
    }
    return { sessions: out, history: [] }
  },
}
