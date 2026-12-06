// Read-only access to the SQLite databases some agents keep their chats in (opencode, Crush,
// Cursor, Zed, Kiro, Goose, ...). The databases sit in other apps' data folders, and the
// collector must never create or change a file there. Two backends behind one interface:
//
// 1. node:sqlite, opened through a `file:` URI with `mode=ro&immutable=1`. A plain read-only
//    open is not enough: on a WAL-mode database SQLite creates `-wal` and `-shm` files next to
//    it (and leaves them behind), and with a live WAL it writes read marks into `-shm`.
//    `immutable=1` turns off locking and every sidecar file, which also means SQLite ignores the
//    WAL. So this backend is used only when the database has no `-wal` file or an empty one,
//    and on Node versions whose node:sqlite parses URIs (22.15+, 23.10+).
// 2. ./file.ts, a plain-TypeScript reader of the file format that opens the database and its
//    `-wal` read-only and applies committed WAL frames itself. Used when the WAL has content
//    (an app has it open, or crashed before a checkpoint), on Node without a URI-capable
//    node:sqlite (Node 20, 21, 22 < 22.15, 23 < 23.10), and when node:sqlite cannot open a file.
//
// Neither backend takes locks, so a write that lands mid-read can show a torn view; adapters
// catch the errors that causes. The file reader scans whole tables, so a large database with a
// live WAL reads slower than through node:sqlite.
//
// Callers name a table and the columns they need; nothing else is read. `prefix` filters on a
// TEXT column prefix (node:sqlite pushes it into SQL, the fallback filters while scanning).

import { stat } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

import { SqliteFile, type Value } from './file'

export type { Value } from './file'

export interface RowQuery {
  table: string
  columns: readonly string[]
  /** Keep rows whose `column` text starts with `prefix`. */
  prefix?: { column: string; value: string }
}

export interface Db {
  hasTable(name: string): boolean
  columns(table: string): string[]
  rows(q: RowQuery): Iterable<Record<string, Value>>
  close(): void
}

/** Databases bigger than this are skipped (Cursor's global store can grow to gigabytes). */
export const MAX_DB_BYTES = 4 * 1024 * 1024 * 1024

interface NodeStatement {
  iterate(...params: unknown[]): Iterable<Record<string, unknown>>
  all(...params: unknown[]): Record<string, unknown>[]
  setReadBigInts?(on: boolean): void
}
interface NodeDatabase {
  prepare(sql: string): NodeStatement
  close(): void
}
type NodeSqlite = {
  DatabaseSync: new (path: string, opts?: Record<string, unknown>) => NodeDatabase
}

let nodeSqlite: Promise<NodeSqlite | null> | undefined

/** node:sqlite if this Node has it, without printing its ExperimentalWarning. */
function loadNodeSqlite(): Promise<NodeSqlite | null> {
  nodeSqlite ??= (async () => {
    // A function-valued property, so it can be swapped and restored as a plain value.
    const proc = process as unknown as { emitWarning: (w: unknown, ...rest: unknown[]) => void }
    const original = proc.emitWarning
    proc.emitWarning = (w, ...rest) => {
      const text = typeof w === 'string' ? w : w instanceof Error ? w.message : ''
      if (!/sqlite/i.test(text)) original.call(process, w, ...rest)
    }
    try {
      // Built at runtime: bundlers strip `node:` from builtin specifiers, and `sqlite` without
      // the prefix is not a builtin (node:sqlite is prefix-only).
      const specifier = ['node', 'sqlite'].join(':')
      const m = (await import(specifier)) as NodeSqlite
      return typeof m.DatabaseSync === 'function' ? m : null
    } catch {
      return null
    } finally {
      proc.emitWarning = original
    }
  })()
  return nodeSqlite
}

const ident = (s: string) => `"${s.replace(/"/g, '""')}"`

function toValue(v: unknown): Value {
  if (v === null || v === undefined) return null
  if (typeof v === 'bigint') return v >= -(2n ** 53n) && v <= 2n ** 53n ? Number(v) : v
  if (typeof v === 'number' || typeof v === 'string') return v
  if (v instanceof Uint8Array) return v
  return null
}

function nodeDb(db: NodeDatabase): Db {
  const tables = new Map<string, string[]>()
  for (const r of db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()) {
    if (typeof r.name !== 'string') continue
    const cols = db
      .prepare(`PRAGMA table_info(${ident(r.name)})`)
      .all()
      .map((c) => String(c.name))
    tables.set(r.name, cols)
  }
  return {
    hasTable: (n) => tables.has(n),
    columns: (t) => tables.get(t) ?? [],
    *rows(q) {
      const have = tables.get(q.table)
      if (!have) return
      const cols = q.columns.filter((c) => have.includes(c))
      if (!cols.length) return
      let sql = `SELECT ${cols.map(ident).join(', ')} FROM ${ident(q.table)}`
      const params: string[] = []
      if (q.prefix && have.includes(q.prefix.column)) {
        // Range on the raw column so a UNIQUE/PRIMARY index can serve it; GLOB-free, case exact.
        const c = ident(q.prefix.column)
        sql += ` WHERE ${c} >= ? AND ${c} < ?`
        params.push(q.prefix.value, q.prefix.value + '￿')
      }
      const stmt = db.prepare(sql)
      stmt.setReadBigInts?.(true) // or an INTEGER past 2^53 throws
      for (const r of stmt.iterate(...params)) {
        const out: Record<string, Value> = {}
        for (const c of cols) out[c] = toValue(r[c])
        yield out
      }
    },
    close: () => db.close(),
  }
}

function fileDb(f: SqliteFile): Db {
  const tables = f.tables()
  return {
    hasTable: (n) => tables.has(n),
    columns: (t) => tables.get(t)?.columns ?? [],
    *rows(q) {
      const t = tables.get(q.table)
      if (!t) return
      const idx = q.columns.map((c) => t.columns.indexOf(c))
      const p = q.prefix ? t.columns.indexOf(q.prefix.column) : -1
      for (const [rowid, values] of f.scan(t.root)) {
        const get = (i: number): Value =>
          i < 0 ? null : i === t.rowidColumn && values[i] === null ? rowid : (values[i] ?? null)
        if (q.prefix) {
          const v = get(p)
          const s = typeof v === 'string' ? v : v instanceof Uint8Array ? text(v) : ''
          if (!s.startsWith(q.prefix.value)) continue
        }
        const out: Record<string, Value> = {}
        q.columns.forEach((c, i) => {
          if (idx[i]! >= 0) out[c] = get(idx[i]!)
        })
        yield out
      }
    },
    close: () => f.close(),
  }
}

/** Force a backend (tests). */
export type Backend = 'auto' | 'node' | 'file'

/**
 * node:sqlite opens with SQLITE_OPEN_URI from Node 22.15 and 23.10. Older builds would take the
 * URI as a relative file name and fail; skip them rather than rely on that.
 */
function nodeTakesUri(): boolean {
  const [major = 0, minor = 0] = process.versions.node.split('.').map(Number)
  return major > 23 || (major === 23 && minor >= 10) || (major === 22 && minor >= 15)
}

/**
 * `path` as a URI that opens it read-only with no locks and no `-wal`, `-shm` or `-journal`
 * access, so SQLite never creates or writes a file next to it. pathToFileURL percent-encodes
 * `?`, `#` and `%` in the path, which SQLite decodes.
 */
function immutableUri(path: string): string {
  return `${pathToFileURL(path).href}?mode=ro&immutable=1`
}

/** Whether `path-wal` exists and is not empty: committed rows may live only there. */
async function hasWal(path: string): Promise<boolean> {
  try {
    return (await stat(`${path}-wal`)).size > 0
  } catch {
    return false
  }
}

/**
 * Open a database read-only, or undefined when it is missing, too big or unreadable by both
 * backends. Never creates or writes a file. Never throws.
 */
export async function openDb(path: string, backend: Backend = 'auto'): Promise<Db | undefined> {
  try {
    const s = await stat(path)
    if (!s.isFile() || s.size > MAX_DB_BYTES || s.size < 512) return undefined
  } catch {
    return undefined
  }
  if (backend !== 'file') {
    // immutable=1 ignores the WAL, so a WAL with content goes to the file reader instead.
    const m = nodeTakesUri() && !(await hasWal(path)) ? await loadNodeSqlite() : null
    if (m) {
      try {
        const db = new m.DatabaseSync(immutableUri(path), { readOnly: true })
        try {
          return nodeDb(db)
        } catch {
          db.close()
        }
      } catch {
        // a format this SQLite refuses: try the file reader
      }
    }
    if (backend === 'node') return undefined
  }
  try {
    return fileDb(new SqliteFile(path))
  } catch {
    return undefined
  }
}

const utf8 = new TextDecoder()

/** A TEXT or BLOB value as text ('' otherwise). */
export function text(v: Value | undefined): string {
  if (typeof v === 'string') return v
  if (v instanceof Uint8Array) return utf8.decode(v)
  return ''
}

/** A TEXT or BLOB value parsed as a JSON object, or undefined. */
export function json(
  v: Value | undefined,
  reviver?: (key: string, value: unknown) => unknown,
): Record<string, unknown> | undefined {
  const s = text(v)
  if (!s || (s[0] !== '{' && s[0] !== '[')) return undefined
  try {
    const o: unknown = JSON.parse(s, reviver)
    return o !== null && typeof o === 'object' && !Array.isArray(o)
      ? (o as Record<string, unknown>)
      : undefined
  } catch {
    return undefined
  }
}

/** An INTEGER value as a number, or undefined. */
export function num(v: Value | undefined): number | undefined {
  if (typeof v === 'number') return v
  if (typeof v === 'bigint') return Number(v)
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v)
  return undefined
}
