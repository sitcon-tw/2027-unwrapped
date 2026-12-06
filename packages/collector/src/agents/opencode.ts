// opencode and Kilo Code CLI adapters (Kilo is an opencode fork with the same storage).
//
// Three storage generations, all still found on disk, read in this order with session ids and
// message ids deduplicated across them (migrations keep both):
//
// - v2 SQLite (opencode 2.x): session_v2 / session_message / session_part in opencode.db.
// - v1 SQLite (opencode 1.2+, Kilo): session / message / part in the same file. Read only for
//   sessions not already read from session_v2.
// - Legacy JSON (before ~1.2): storage/{session,message,part}/... beside the database.
//
// Databases: <data>/<app>/<prefix>*.db for every channel (opencode.db, opencode-local.db, ...;
// Kilo also kilo-<channel>.db), plus $OPENCODE_DB / $KILO_DB (absolute or relative to the data
// dir). <data> is $XDG_DATA_HOME and ~/.local/share on every OS (Windows included).
// opencode-next.db (the v2 beta) is read only when opencode.db has no session_v2 table.
//
// Human prompts: user messages in sessions without a parent; v1 text parts not marked
// synthetic/ignored, no subtask/compaction parts; v2 rows of type 'user' only (synthetic, system,
// skill and shell rows are injected or user-run commands). opencode expands slash commands into
// their template text before storing them, so there is no bare-command form to filter.
// Replies: one per assistant message, model = modelID (v1) or model.id (v2). Tools: part tool
// name. Interrupts: MessageAbortedError (v1), idle outcome 'interrupted' (v2). Plan: agent/mode
// 'plan'. Child sessions (parent_id) are subagent sessions: human false.
//
// Never read: session titles, summaries, tool state (input/output/metadata), file parts, patches,
// snapshots, error details, prompts of subtask parts. The JSON reviver drops those keys, and v2
// rows of unneeded types are skipped before parsing. Tables other than session*, message, part
// (account, credential, control_account, ...) are never selected.

import { isAbsolute, join } from 'node:path'

import { AGENT } from '../dicts'
import type { CollectContext } from '../modules/types'
import { type Db, json, num, openDb, text } from '../sqlite'
import { globalStorageDirs } from './cline'
import { real, sqliteBackend } from './db-util'
import { migratedSessionId } from './kilo-ext'
import type { AgentAdapter, AgentSession, AgentSourceData } from './types'
import { exists, list, readJson, rec, roots, Seen, str, walk, when, type Rec } from './util'

/** Keys dropped while parsing, wherever they appear. */
const FORBIDDEN = new Set([
  'input',
  'output',
  'metadata',
  'state',
  'raw',
  'title',
  'summary',
  'diffs',
  'prompt',
  'system',
  'attachments',
  'files',
  'url',
  'source',
  'data',
  'args',
  'arguments',
  'result',
  'content',
  'body',
  'structured',
  'permission',
  'revert',
  'snapshot',
  'hash',
])
const reviver = (key: string, value: unknown): unknown => (FORBIDDEN.has(key) ? undefined : value)

/** One opencode-family app. */
export interface OpencodeFamily {
  agent: number
  /** Directory under the XDG data dir ('opencode', 'kilo'). */
  dir: string
  /** Database name prefixes, main one first: <prefix>.db and <prefix>-<channel>.db. */
  prefixes: readonly string[]
  /** Env var naming the database (absolute, or relative to the data dir). */
  dbEnv: string
  /** Beta database read only when the main one has no v2 tables. */
  nextDb?: string
  /** Name used in warnings. */
  label: string
}

export const OPENCODE: OpencodeFamily = {
  agent: AGENT.opencode,
  dir: 'opencode',
  prefixes: ['opencode'],
  dbEnv: 'OPENCODE_DB',
  nextDb: 'opencode-next.db',
  label: 'opencode',
}

export const KILO: OpencodeFamily = {
  agent: AGENT.kiloCode,
  dir: 'kilo',
  prefixes: ['kilo', 'opencode'],
  dbEnv: 'KILO_DB',
  label: 'Kilo',
}

interface Part {
  key: string
  at: number | undefined
  p: Rec
}
interface Msg {
  id: string
  sid: string
  order: number
  at: number | undefined
  info: Rec
  parts: Part[]
}
interface SessionInfo {
  human: boolean
  dir?: string
}

interface State {
  fam: OpencodeFamily
  ctx: CollectContext
  sessions: Seen
  messages: Seen
  out: AgentSession[]
}

const stamp = (v: unknown, fallback?: unknown): [number, number] | undefined =>
  when(v) ?? when(fallback)

/** Events for one v1/legacy session (messages already sorted). */
function v1Session(st: State, id: string, info: SessionInfo, msgs: Msg[]): void {
  const s: AgentSession = { agent: st.fam.agent, id, human: info.human, plan: false, events: [] }
  if (info.dir) st.ctx.agentCwds.add(info.dir)
  for (const m of msgs) {
    const i = m.info
    if (i.agent === 'plan' || i.mode === 'plan') s.plan = true
    const t = stamp(rec(i.time)?.created, m.at)
    if (!t) continue
    const [at, offset] = t
    if (i.role === 'user') {
      if (!s.human) continue
      if (m.parts.some((p) => p.p.type === 'subtask' || p.p.type === 'compaction')) continue
      const texts: string[] = []
      for (const { p } of m.parts) {
        if (p.type !== 'text' || p.synthetic === true || p.ignored === true) continue
        const tx = str(p.text)
        if (tx) texts.push(tx)
      }
      if (texts.length) s.events.push({ kind: 'human', at, offset, text: texts.join('\n') })
    } else if (i.role === 'assistant') {
      const cwd = str(rec(i.path)?.cwd)
      if (cwd) st.ctx.agentCwds.add(cwd)
      s.events.push({ kind: 'reply', at, offset, model: str(i.modelID) ?? '' })
      for (const { p, at: pat } of m.parts) {
        if (p.type !== 'tool') continue
        const name = str(p.tool)
        const pt = (pat !== undefined && when(pat)) || t
        if (name) s.events.push({ kind: 'tool', at: pt[0], offset: pt[1], name })
      }
      if (rec(i.error)?.name === 'MessageAbortedError')
        s.events.push({ kind: 'interrupt', at, offset })
    }
  }
  st.out.push(s)
}

const byOrder = (a: { at?: number; order: number; id: string }, b: typeof a) =>
  (a.at ?? 0) - (b.at ?? 0) || a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

function readV1(st: State, db: Db): void {
  const sessions = new Map<string, SessionInfo>()
  for (const r of db.rows({ table: 'session', columns: ['id', 'parent_id', 'directory'] })) {
    const id = text(r.id)
    if (!id || !st.sessions.first(id)) continue
    sessions.set(id, { human: !text(r.parent_id), dir: text(r.directory) || undefined })
  }
  if (!sessions.size) return
  const msgs = new Map<string, Msg>()
  let order = 0
  for (const r of db.rows({
    table: 'message',
    columns: ['id', 'session_id', 'time_created', 'data'],
  })) {
    const sid = text(r.session_id)
    const id = text(r.id)
    if (!sessions.has(sid) || !id || !st.messages.first(id)) continue
    const info = json(r.data, reviver)
    if (!info) continue
    msgs.set(id, { id, sid, order: order++, at: num(r.time_created), info, parts: [] })
  }
  if (db.hasTable('part')) {
    for (const r of db.rows({
      table: 'part',
      columns: ['id', 'message_id', 'time_created', 'data'],
    })) {
      const m = msgs.get(text(r.message_id))
      if (!m) continue
      const p = json(r.data, reviver)
      if (p) m.parts.push({ key: text(r.id), at: num(r.time_created), p })
    }
  }
  const bySession = new Map<string, Msg[]>()
  for (const m of msgs.values()) {
    m.parts.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    const l = bySession.get(m.sid) ?? []
    l.push(m)
    bySession.set(m.sid, l)
  }
  for (const [id, info] of sessions) {
    const l = (bySession.get(id) ?? []).sort(byOrder)
    v1Session(st, id, info, l)
  }
}

/** session_message types that are parsed; the rest are skipped unread. */
const V2_TYPES = new Set(['user', 'assistant', 'idle', 'agent-switched'])

function readV2(st: State, db: Db): void {
  const sessions = new Map<string, SessionInfo>()
  for (const r of db.rows({ table: 'session_v2', columns: ['id', 'parent_id', 'directory'] })) {
    const id = text(r.id)
    if (!id || !st.sessions.first(id)) continue
    sessions.set(id, { human: !text(r.parent_id), dir: text(r.directory) || undefined })
  }
  if (!sessions.size) return
  const msgs = new Map<string, Msg & { type: string; seq: number }>()
  let order = 0
  for (const r of db.rows({
    table: 'session_message',
    columns: ['id', 'session_id', 'type', 'seq', 'time_created', 'data'],
  })) {
    const sid = text(r.session_id)
    const id = text(r.id)
    const type = text(r.type)
    if (!sessions.has(sid) || !id || !V2_TYPES.has(type)) continue
    if (!st.messages.first(id)) continue
    // A user row's text sits under `text`, which the reviver keeps.
    const info = json(r.data, reviver) ?? {}
    msgs.set(id, {
      id,
      sid,
      type,
      seq: num(r.seq) ?? order,
      order: order++,
      at: num(r.time_created),
      info,
      parts: [],
    })
  }
  if (db.hasTable('session_part')) {
    for (const r of db.rows({
      table: 'session_part',
      columns: ['message_id', 'ordinal', 'type', 'time_created', 'data'],
    })) {
      if (text(r.type) !== 'tool') continue
      const m = msgs.get(text(r.message_id))
      if (!m) continue
      const p = json(r.data, reviver)
      if (p)
        m.parts.push({
          key: String(num(r.ordinal) ?? 0).padStart(8, '0'),
          at: num(r.time_created),
          p,
        })
    }
  }
  const bySession = new Map<string, (Msg & { type: string; seq: number })[]>()
  for (const m of msgs.values()) {
    const l = bySession.get(m.sid) ?? []
    l.push(m)
    bySession.set(m.sid, l)
  }
  for (const [id, info] of sessions) {
    const s: AgentSession = { agent: st.fam.agent, id, human: info.human, plan: false, events: [] }
    if (info.dir) st.ctx.agentCwds.add(info.dir)
    const l = (bySession.get(id) ?? []).sort((a, b) => a.seq - b.seq || a.order - b.order)
    for (const m of l) {
      const i = m.info
      if (i.agent === 'plan') s.plan = true
      const t = stamp(m.at, rec(i.time)?.created)
      if (!t) continue
      const [at, offset] = t
      if (m.type === 'user') {
        const tx = str(i.text)
        if (s.human && tx) s.events.push({ kind: 'human', at, offset, text: tx })
      } else if (m.type === 'assistant') {
        s.events.push({ kind: 'reply', at, offset, model: str(rec(i.model)?.id) ?? '' })
        m.parts.sort((a, b) => (a.key < b.key ? -1 : 1))
        for (const { p, at: pat } of m.parts) {
          const name = str(p.name)
          const pt = (pat !== undefined && when(pat)) || t
          if (name) s.events.push({ kind: 'tool', at: pt[0], offset: pt[1], name })
        }
      } else if (m.type === 'idle') {
        if (i.outcome === 'interrupted') s.events.push({ kind: 'interrupt', at, offset })
      }
    }
    st.out.push(s)
  }
}

/** Reads one database; returns whether it has v2 tables. */
async function readDb(st: State, path: string): Promise<boolean> {
  const db = await openDb(path, sqliteBackend(st.ctx))
  if (!db) {
    st.ctx.warn('other', `${st.fam.label} sessions could not be read`)
    return false
  }
  try {
    const v2 = db.hasTable('session_v2')
    if (v2 && db.hasTable('session_message')) readV2(st, db)
    if (db.hasTable('session') && db.hasTable('message')) readV1(st, db)
    return v2
  } catch {
    st.ctx.warn('other', `${st.fam.label} sessions could not be read`)
    return false
  } finally {
    db.close()
  }
}

/** Legacy JSON storage: storage/session/<project>/<id>.json, message/<sid>/, part/<mid>/. */
async function readStorage(st: State, root: string): Promise<void> {
  const files = await walk(join(root, 'session'), 1, (n) => n.endsWith('.json'))
  for (const f of files) {
    const si = rec(await readJson(f, reviver))
    const id = str(si?.id)
    if (!si || !id || !st.sessions.first(id)) continue
    const msgs: Msg[] = []
    let order = 0
    for (const e of await list(join(root, 'message', id))) {
      if (!e.file || !e.name.endsWith('.json')) continue
      const info = rec(await readJson(e.path, reviver))
      const mid = str(info?.id) ?? e.name.slice(0, -5)
      if (!info || !st.messages.first(mid)) continue
      const parts: Part[] = []
      for (const pe of await list(join(root, 'part', mid))) {
        if (!pe.file || !pe.name.endsWith('.json')) continue
        const p = rec(await readJson(pe.path, reviver))
        if (p) parts.push({ key: str(p.id) ?? pe.name, at: undefined, p })
      }
      parts.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
      const at = rec(info.time)?.created
      msgs.push({
        id: mid,
        sid: id,
        order: order++,
        at: typeof at === 'number' ? at : undefined,
        info,
        parts,
      })
    }
    msgs.sort(byOrder)
    v1Session(st, id, { human: !str(si.parentID), dir: str(si.directory) }, msgs)
  }
}

/** Reads every database and legacy store of an opencode-family app. */
export async function readOpencodeFamily(
  ctx: CollectContext,
  fam: OpencodeFamily,
): Promise<AgentSourceData> {
  const st: State = { fam, ctx, sessions: new Seen(), messages: new Seen(), out: [] }
  try {
    const dirs = roots(ctx).data.map((d) => join(d, fam.dir))
    const seenDb = new Seen()
    const names = new RegExp(
      `^(${fam.prefixes.map((p) => p.replace(/\W/g, '\\$&')).join('|')})(-[\\w.-]+)?\\.db$`,
    )
    const override = ctx.env[fam.dbEnv]
    if (override) {
      const paths = isAbsolute(override) ? [override] : dirs.map((d) => join(d, override))
      for (const p of paths) {
        if (!(await exists(p))) continue
        if (seenDb.first(await real(p))) await readDb(st, p)
      }
    }
    for (const dir of dirs) {
      const dbs = (await list(dir)).filter((e) => e.file && names.test(e.name))
      const main = `${fam.prefixes[0]}.db`
      // Main database first, then the other channels; the beta DB last and conditionally.
      dbs.sort((a, b) => Number(b.name === main) - Number(a.name === main))
      let mainV2 = false
      const deferred: string[] = []
      for (const e of dbs) {
        if (e.name === fam.nextDb) {
          deferred.push(e.path)
          continue
        }
        if (!seenDb.first(await real(e.path))) continue
        const v2 = await readDb(st, e.path)
        if (e.name === main) mainV2 = v2
      }
      if (!mainV2) for (const p of deferred) if (seenDb.first(await real(p))) await readDb(st, p)
      await readStorage(st, join(dir, 'storage'))
    }
  } catch {
    ctx.warn('other', `${fam.label} sessions could not be read`)
  }
  return { sessions: st.out, history: [] }
}

export const opencode: AgentAdapter = {
  agent: AGENT.opencode,
  read: (ctx) => readOpencodeFamily(ctx, OPENCODE),
}

/**
 * Kilo imports Roo Code tasks into kilo.db as `ses_migrated_<sha1("roo:" + taskId)>`. While the
 * Roo task folder is still on disk the Roo adapter counts it (it happened in Roo), so the
 * imported copy is dropped here.
 */
async function rooImportIds(ctx: CollectContext): Promise<Set<string>> {
  const ids = new Set<string>()
  for (const d of globalStorageDirs(ctx, 'rooveterinaryinc.roo-cline'))
    for (const e of await list(join(d, 'tasks')))
      if (e.dir) ids.add(migratedSessionId(e.name, 'roo'))
  return ids
}

export const kiloCli: AgentAdapter = {
  agent: AGENT.kiloCode,
  async read(ctx) {
    const data = await readOpencodeFamily(ctx, KILO)
    const roo = await rooImportIds(ctx)
    if (roo.size) data.sessions = data.sessions.filter((s) => !roo.has(s.id))
    return data
  },
}
