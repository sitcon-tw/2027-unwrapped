import { mkdtempSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { beforeAll, describe, expect, it } from 'vitest'

import { columnsOf } from '../src/sqlite/file'
import { type Db, openDb, text } from '../src/sqlite/index'

// The fixture is written with node:sqlite (the test runner's Node has it); the reader under test
// is the plain-TypeScript fallback, checked against node:sqlite on the same file.
const require = createRequire(import.meta.url)
const { DatabaseSync } = require('node:sqlite') as typeof import('node:sqlite')

const dir = mkdtempSync(join(tmpdir(), 'sc42-sqlite-'))
const big = 'x'.repeat(20_000) + '尾巴'

function build(path: string, wal: boolean): InstanceType<typeof DatabaseSync> {
  const db = new DatabaseSync(path)
  db.exec('PRAGMA page_size = 1024')
  if (wal) db.exec('PRAGMA journal_mode = WAL; PRAGMA wal_autocheckpoint = 0')
  db.exec(`CREATE TABLE "kv" (key TEXT UNIQUE ON CONFLICT REPLACE, value BLOB);
    CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT, n INTEGER, f REAL, b BLOB,
      CONSTRAINT x UNIQUE (name));`)
  const ins = db.prepare('INSERT INTO t (id, name, n, f, b) VALUES (?, ?, ?, ?, ?)')
  for (let i = 1; i <= 500; i++)
    ins.run(
      i,
      `row-${i}`,
      i % 7 === 0 ? -(2 ** 40) * i : i * 1000,
      i / 4,
      new Uint8Array([i % 256]),
    )
  ins.run(10_000, 'big', 2n ** 62n, null, Buffer.from(big))
  const kv = db.prepare('INSERT INTO kv VALUES (?, ?)')
  for (let i = 0; i < 300; i++) kv.run(`${i % 2 ? 'composerData' : 'bubbleId'}:${i}`, `{"i":${i}}`)
  return db
}

const plain = (v: unknown) =>
  typeof v === 'bigint' ? `${v}n` : v instanceof Uint8Array ? Buffer.from(v).toString('base64') : v
const sorted = (db: Db, q: Parameters<Db['rows']>[0]) =>
  [...db.rows(q)]
    .map((r) => JSON.stringify(Object.entries(r).map(([k, v]) => [k, plain(v)])))
    .sort()

describe('SQLite fallback reader', () => {
  let plainPath: string
  let walPath: string
  let walDb: InstanceType<typeof DatabaseSync>

  beforeAll(() => {
    plainPath = join(dir, 'plain.db')
    build(plainPath, false).close()
    walPath = join(dir, 'wal.db')
    walDb = build(walPath, true)
    // Committed into the WAL only (no checkpoint): the reader must apply the frames.
    walDb.exec("UPDATE t SET name = 'renamed' WHERE id = 3; DELETE FROM t WHERE id = 4;")
  })

  for (const which of ['plain', 'wal'] as const) {
    it(`matches node:sqlite on the ${which} database`, async () => {
      const path = which === 'plain' ? plainPath : walPath
      const a = (await openDb(path, 'node'))!
      const b = (await openDb(path, 'file'))!
      expect(b.columns('t')).toEqual(['id', 'name', 'n', 'f', 'b'])
      const q = { table: 't', columns: ['id', 'name', 'n', 'f', 'b'] }
      expect(sorted(b, q)).toEqual(sorted(a, q))
      const p = {
        table: 'kv',
        columns: ['key', 'value'],
        prefix: { column: 'key', value: 'composerData:' },
      }
      expect(sorted(b, p)).toEqual(sorted(a, p))
      expect(sorted(b, p)).toHaveLength(150)
      const row = [...b.rows({ table: 't', columns: ['b'] })].find((r) =>
        text(r.b).endsWith('尾巴'),
      )
      expect(text(row?.b)).toBe(big)
      a.close()
      b.close()
    })
  }

  it('sees WAL-only changes', async () => {
    const b = (await openDb(walPath, 'file'))!
    const names = [...b.rows({ table: 't', columns: ['id', 'name'] })]
    expect(names.find((r) => r.id === 3)?.name).toBe('renamed')
    expect(names.find((r) => r.id === 4)).toBeUndefined()
    b.close()
  })

  it('returns undefined for missing or non-SQLite files', async () => {
    expect(await openDb(join(dir, 'nope.db'))).toBeUndefined()
    const { writeFileSync } = await import('node:fs')
    writeFileSync(join(dir, 'junk.db'), 'x'.repeat(4096))
    expect(await openDb(join(dir, 'junk.db'), 'file')).toBeUndefined()
  })

  it('parses column names from CREATE TABLE', () => {
    expect(
      columnsOf(
        'CREATE TABLE `m` (`id` text PRIMARY KEY, "a b" INTEGER, [c] TEXT DEFAULT (x(1, 2)), d, CONSTRAINT k FOREIGN KEY (d) REFERENCES z(id))',
      ),
    ).toEqual({ columns: ['id', 'a b', 'c', 'd'], rowidColumn: -1 })
    expect(columnsOf('CREATE TABLE t (id INTEGER PRIMARY KEY, v)').rowidColumn).toBe(0)
  })
})
