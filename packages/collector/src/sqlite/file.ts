// A small read-only SQLite file reader in plain TypeScript, for databases whose WAL has content
// (node:sqlite would have to write `-shm` to read it), for Node versions whose node:sqlite cannot
// open a URI (Node 20, 21, 22 < 22.15, 23 < 23.10) and for databases node:sqlite cannot open. It
// opens the database and its `-wal` read-only and never touches `-shm`.
//
// It reads the documented file format (https://www.sqlite.org/fileformat2.html) and nothing
// else: page 1's sqlite_schema, table b-trees (interior 0x05, leaf 0x0d), overflow chains and
// records. Committed WAL frames (https://www.sqlite.org/walformat.html) are applied over the main
// file, so a database that its app has open in WAL mode reads as of its last commit. Indexes,
// WITHOUT ROWID tables and SQL are out of scope: callers scan whole tables and filter in JS.
//
// Pages are read on demand through one file descriptor, so a large database is never loaded
// into memory at once.

import { closeSync, fstatSync, openSync, readSync } from 'node:fs'

export type Value = null | number | bigint | string | Uint8Array

const WAL_MAGIC_LE = 0x377f0682
const WAL_MAGIC_BE = 0x377f0683

function readAt(fd: number, offset: number, length: number): Buffer {
  const buf = Buffer.alloc(length)
  let done = 0
  while (done < length) {
    const n = readSync(fd, buf, done, length - done, offset + done)
    if (n <= 0) break
    done += n
  }
  return done === length ? buf : buf.subarray(0, done)
}

/** SQLite varint at `pos`: [value, bytes used]. Values over 2^53 lose precision (rowids only). */
function varint(b: Uint8Array, pos: number): [number, number] {
  let v = 0
  for (let i = 0; i < 8; i++) {
    const c = b[pos + i] ?? 0
    v = v * 128 + (c & 0x7f)
    if (c < 0x80) return [v, i + 1]
  }
  return [v * 256 + (b[pos + 8] ?? 0), 9]
}

/** Map page number -> byte offset of that page's image in the -wal file, up to the last commit. */
function walIndex(walFd: number, pageSize: number): Map<number, number> {
  const pages = new Map<number, number>()
  const size = fstatSync(walFd).size
  if (size < 32) return pages
  const h = readAt(walFd, 0, 32)
  const magic = h.readUInt32BE(0)
  if (magic !== WAL_MAGIC_LE && magic !== WAL_MAGIC_BE) return pages
  if (h.readUInt32BE(8) !== pageSize) return pages
  const big = magic === WAL_MAGIC_BE
  const salt1 = h.readUInt32BE(16)
  const salt2 = h.readUInt32BE(20)

  // Checksums run over 32-bit words in the byte order the magic names.
  let s0 = 0
  let s1 = 0
  const sum = (data: Buffer) => {
    for (let i = 0; i + 8 <= data.length; i += 8) {
      const a = big ? data.readUInt32BE(i) : data.readUInt32LE(i)
      const b = big ? data.readUInt32BE(i + 4) : data.readUInt32LE(i + 4)
      s0 = (s0 + a + s1) >>> 0
      s1 = (s1 + b + s0) >>> 0
    }
  }
  sum(h.subarray(0, 24))
  if (s0 !== h.readUInt32BE(24) || s1 !== h.readUInt32BE(28)) return pages

  const frame = 24 + pageSize
  const pending = new Map<number, number>()
  for (let off = 32; off + frame <= size; off += frame) {
    const fh = readAt(walFd, off, 24)
    if (fh.readUInt32BE(8) !== salt1 || fh.readUInt32BE(12) !== salt2) break
    sum(fh.subarray(0, 8))
    sum(readAt(walFd, off + 24, pageSize))
    if (s0 !== fh.readUInt32BE(16) || s1 !== fh.readUInt32BE(20)) break
    pending.set(fh.readUInt32BE(0), off + 24)
    if (fh.readUInt32BE(4) !== 0) {
      // A commit frame: everything up to here is part of the database.
      for (const [p, o] of pending) pages.set(p, o)
      pending.clear()
    }
  }
  return pages
}

export interface TableInfo {
  name: string
  root: number
  columns: string[]
  /** Index of the INTEGER PRIMARY KEY column (stored as the rowid), or -1. */
  rowidColumn: number
}

/** Column names from a CREATE TABLE statement. Table constraints are skipped. */
export function columnsOf(sql: string): { columns: string[]; rowidColumn: number } {
  const open = sql.indexOf('(')
  const close = sql.lastIndexOf(')')
  if (open < 0 || close < open) return { columns: [], rowidColumn: -1 }
  const body = sql.slice(open + 1, close)
  const defs: string[] = []
  let depth = 0
  let quote = ''
  let start = 0
  for (let i = 0; i < body.length; i++) {
    const c = body[i]!
    if (quote) {
      if (c === quote) quote = ''
      continue
    }
    if (c === '"' || c === '`' || c === "'") quote = c
    else if (c === '[') quote = ']'
    else if (c === '(') depth++
    else if (c === ')') depth--
    else if (c === ',' && depth === 0) {
      defs.push(body.slice(start, i))
      start = i + 1
    }
  }
  defs.push(body.slice(start))
  const columns: string[] = []
  let rowidColumn = -1
  for (const raw of defs) {
    const d = raw.trim()
    if (/^(constraint|primary|unique|foreign|check)\b/i.test(d)) continue
    const m = /^("([^"]|"")+"|`[^`]+`|\[[^\]]+\]|'[^']+'|[^\s(]+)/.exec(d)
    if (!m) continue
    const name = m[1]!.replace(/^["`'[]|["`'\]]$/g, '').replace(/""/g, '"')
    if (/^\S+\s+integer\s+primary\s+key\b/i.test(d) && !/\bdesc\b/i.test(d))
      rowidColumn = columns.length
    columns.push(name)
  }
  return { columns, rowidColumn }
}

export class SqliteFile {
  private fd: number
  private walFd: number | undefined
  private wal = new Map<number, number>()
  readonly pageSize: number
  private usable: number
  private decoder: { decode(b: Uint8Array): string }
  private schema: Map<string, TableInfo> | undefined

  constructor(path: string) {
    this.fd = openSync(path, 'r')
    try {
      const h = readAt(this.fd, 0, 100)
      if (h.length < 100 || h.toString('latin1', 0, 16) !== 'SQLite format 3\0')
        throw new Error('not a SQLite database')
      const ps = h.readUInt16BE(16)
      this.pageSize = ps === 1 ? 65536 : ps
      this.usable = this.pageSize - h[20]!
      const enc = h.readUInt32BE(56)
      this.decoder = new TextDecoder(enc === 2 ? 'utf-16le' : enc === 3 ? 'utf-16be' : 'utf-8')
      try {
        this.walFd = openSync(`${path}-wal`, 'r')
        this.wal = walIndex(this.walFd, this.pageSize)
      } catch {
        this.wal = new Map()
      }
    } catch (e) {
      this.close()
      throw e
    }
  }

  close(): void {
    try {
      closeSync(this.fd)
    } catch {
      // already closed
    }
    if (this.walFd !== undefined) {
      try {
        closeSync(this.walFd)
      } catch {
        // already closed
      }
      this.walFd = undefined
    }
  }

  private page(n: number): Buffer {
    const w = this.wal.get(n)
    if (w !== undefined && this.walFd !== undefined) return readAt(this.walFd, w, this.pageSize)
    return readAt(this.fd, (n - 1) * this.pageSize, this.pageSize)
  }

  /** The payload of a leaf cell, following its overflow chain. */
  private payload(page: Buffer, pos: number, size: number): Uint8Array {
    const u = this.usable
    const x = u - 35
    if (size <= x) return page.subarray(pos, pos + size)
    const m = Math.floor(((u - 12) * 32) / 255) - 23
    const k = m + ((size - m) % (u - 4))
    const local = k <= x ? k : m
    const out = Buffer.alloc(size)
    page.copy(out, 0, pos, pos + local)
    let done = local
    let next = page.readUInt32BE(pos + local)
    const seen = new Set<number>()
    while (done < size && next !== 0 && !seen.has(next)) {
      seen.add(next)
      const ov = this.page(next)
      const take = Math.min(u - 4, size - done)
      ov.copy(out, done, 4, 4 + take)
      done += take
      next = ov.readUInt32BE(0)
    }
    return out
  }

  private record(p: Uint8Array): Value[] {
    const [hsize, n0] = varint(p, 0)
    const types: number[] = []
    for (let i = n0; i < hsize;) {
      const [t, n] = varint(p, i)
      types.push(t)
      i += n
    }
    const view = new DataView(p.buffer, p.byteOffset, p.byteLength)
    const out: Value[] = []
    let pos = hsize
    for (const t of types) {
      switch (t) {
        case 0:
          out.push(null)
          break
        case 1:
          out.push(view.getInt8(pos))
          pos += 1
          break
        case 2:
          out.push(view.getInt16(pos))
          pos += 2
          break
        case 3:
          out.push((view.getInt8(pos) << 16) | view.getUint16(pos + 1))
          pos += 3
          break
        case 4:
          out.push(view.getInt32(pos))
          pos += 4
          break
        case 5: {
          const hi = view.getInt16(pos)
          out.push(hi * 2 ** 32 + view.getUint32(pos + 2))
          pos += 6
          break
        }
        case 6: {
          const v = view.getBigInt64(pos)
          out.push(v >= -(2n ** 53n) && v <= 2n ** 53n ? Number(v) : v)
          pos += 8
          break
        }
        case 7:
          out.push(view.getFloat64(pos))
          pos += 8
          break
        case 8:
          out.push(0)
          break
        case 9:
          out.push(1)
          break
        default: {
          if (t < 12) {
            out.push(null)
            break
          }
          const len = t % 2 === 0 ? (t - 12) / 2 : (t - 13) / 2
          const bytes = p.subarray(pos, pos + len)
          out.push(t % 2 === 0 ? bytes : this.decoder.decode(bytes))
          pos += len
        }
      }
    }
    return out
  }

  /** Every row of the table b-tree rooted at `root`, as [rowid, values], in rowid order. */
  *scan(root: number): Generator<[number, Value[]]> {
    const stack: number[] = [root]
    const seen = new Set<number>()
    while (stack.length) {
      const n = stack.pop()!
      if (seen.has(n)) continue
      seen.add(n)
      const page = this.page(n)
      const base = n === 1 ? 100 : 0
      const kind = page[base]
      const cells = page.readUInt16BE(base + 3)
      if (kind === 0x05) {
        const children: number[] = []
        for (let i = 0; i < cells; i++) {
          const ptr = page.readUInt16BE(base + 12 + i * 2)
          children.push(page.readUInt32BE(ptr))
        }
        children.push(page.readUInt32BE(base + 8))
        // Depth-first, left to right: push in reverse.
        for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]!)
      } else if (kind === 0x0d) {
        for (let i = 0; i < cells; i++) {
          let pos = page.readUInt16BE(base + 8 + i * 2)
          const [size, a] = varint(page, pos)
          pos += a
          const [rowid, b] = varint(page, pos)
          pos += b
          yield [rowid, this.record(this.payload(page, pos, size))]
        }
      }
    }
  }

  /** Tables by name, from sqlite_schema (page 1). */
  tables(): Map<string, TableInfo> {
    if (this.schema) return this.schema
    const out = new Map<string, TableInfo>()
    for (const [, row] of this.scan(1)) {
      const [type, name, , root, sql] = row
      if (type !== 'table' || typeof name !== 'string' || typeof root !== 'number' || !root)
        continue
      if (typeof sql !== 'string' || /\bwithout\s+rowid\b/i.test(sql)) continue
      out.set(name, { name, root, ...columnsOf(sql) })
    }
    this.schema = out
    return out
  }
}
