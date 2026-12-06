// Google Antigravity adapter (IDE 2.x and the `agy` CLI).
//
// Reads ~/.gemini/{antigravity-ide,antigravity,antigravity-cli}/conversations/<cascadeId>.db, one
// SQLite file per conversation (1.x *.pb files are encrypted / RPC-only and skipped). Every blob is
// raw protobuf without a published schema, so a minimal wire-format walker below extracts only
// these field numbers (checked against a real CLI store):
//
// - steps(idx, step_type, status, metadata, step_payload), in idx order:
//   - metadata.1 = {1: unix seconds, 2: nanos}: the step time.
//   - step_type 14 (USER_INPUT): the typed prompt is step_payload.19.2 (else the 19.3.1 items).
//   - step_type 15 (PLANNER_RESPONSE): one reply; tool calls are step_payload.20.7 (repeated),
//     name = .2 (.1 call id and .3 arguments are never decoded). Model enum = metadata.9.1.
//   - status 7 = cancelled by the user: one interrupt per turn.
// - gen_metadata.data.1: .4.1 model enum and .19 model config id (e.g. gemini-…), used to map the
//   enum to an id; .20 key/value pairs, of which only parent_cascade_id / subagent_type are read
//   (a subagent conversation: human false).
// - trajectory_metadata_blob.data.1.1: the workspace file:// URI (cwd).
// Conversations are deduplicated by cascade id (the file name) across the three directories.
// No plan-mode marker is known.
//
// Never decoded: tool arguments and results, response and thinking text, planner config, prompts
// of other step types (system reminders), titles, the other tables.

import { basename, join } from 'node:path'

import { AGENT } from '../dicts'
import type { CollectContext } from '../modules/types'
import { machineOffset } from '../time'
import { num, openDb, type Value } from '../sqlite'
import { sqliteBackend } from './db-util'
import type { AgentAdapter, AgentSession, AgentSourceData } from './types'
import { list, Seen } from './util'

// ------------------------------------------------------------------ protobuf wire-format walker

type Field = { n: number; v: bigint | Uint8Array }

/** Top-level fields of one message (varints and length-delimited only); undefined if malformed. */
export function pbFields(b: Uint8Array): Field[] | undefined {
  const out: Field[] = []
  let p = 0
  const varint = (): bigint | undefined => {
    let r = 0n
    let shift = 0n
    for (let i = 0; i < 10; i++) {
      if (p >= b.length) return undefined
      const x = b[p++]!
      r |= BigInt(x & 0x7f) << shift
      if (!(x & 0x80)) return r
      shift += 7n
    }
    return undefined
  }
  while (p < b.length) {
    const tag = varint()
    if (tag === undefined) return undefined
    const n = Number(tag >> 3n)
    const wt = Number(tag & 7n)
    if (n === 0) return undefined
    if (wt === 0) {
      const v = varint()
      if (v === undefined) return undefined
      out.push({ n, v })
    } else if (wt === 1) p += 8
    else if (wt === 5) p += 4
    else if (wt === 2) {
      const l = varint()
      if (l === undefined || p + Number(l) > b.length) return undefined
      out.push({ n, v: b.subarray(p, p + Number(l)) })
      p += Number(l)
    } else return undefined
    if (p > b.length) return undefined
  }
  return out
}

/** Values at a field path (repeated fields give several). */
export function pbGet(b: Uint8Array | undefined, path: readonly number[]): (bigint | Uint8Array)[] {
  if (!b) return []
  const fs = pbFields(b)
  if (!fs) return []
  const out: (bigint | Uint8Array)[] = []
  for (const f of fs) {
    if (f.n !== path[0]) continue
    if (path.length === 1) out.push(f.v)
    else if (f.v instanceof Uint8Array) out.push(...pbGet(f.v, path.slice(1)))
  }
  return out
}

const utf8 = new TextDecoder('utf-8', { fatal: true })
function pbStr(v: bigint | Uint8Array | undefined): string | undefined {
  if (!(v instanceof Uint8Array)) return undefined
  try {
    return utf8.decode(v)
  } catch {
    return undefined
  }
}
const pbNum = (v: bigint | Uint8Array | undefined) =>
  typeof v === 'bigint' ? Number(v) : undefined
const bytes = (v: Value | undefined) => (v instanceof Uint8Array ? v : undefined)

// ------------------------------------------------------------------------------------- reader

const USER_INPUT = 14
const PLANNER_RESPONSE = 15
const CANCELLED = 7

/** file:///a/b%20c → /a/b c (Windows: file:///C:/x → C:/x). */
function uriPath(uri: string): string | undefined {
  if (!uri.startsWith('file://')) return undefined
  try {
    let p = decodeURIComponent(uri.slice(7).replace(/^[^/]*/, ''))
    if (/^\/[A-Za-z]:/.test(p)) p = p.slice(1)
    return p || undefined
  } catch {
    return undefined
  }
}

interface Pending {
  ev: { model: string }
  enumId: number | undefined
}

function readConversation(
  ctx: CollectContext,
  id: string,
  db: NonNullable<Awaited<ReturnType<typeof openDb>>>,
  models: Map<number, string>,
  pending: Pending[],
): AgentSession {
  const s: AgentSession = { agent: AGENT.antigravity, id, human: true, plan: false, events: [] }
  if (db.hasTable('gen_metadata'))
    for (const r of db.rows({ table: 'gen_metadata', columns: ['data'] })) {
      const one = pbGet(bytes(r.data), [1])[0]
      if (!(one instanceof Uint8Array)) continue
      const e = pbNum(pbGet(one, [4, 1])[0])
      const cfg = pbStr(pbGet(one, [19])[0])
      if (e !== undefined && cfg && !models.has(e)) models.set(e, cfg)
      for (const kv of pbGet(one, [20])) {
        if (!(kv instanceof Uint8Array)) continue
        const k = pbStr(pbGet(kv, [1])[0])
        if (k !== 'parent_cascade_id' && k !== 'subagent_type') continue
        if (pbStr(pbGet(kv, [2])[0])) s.human = false
      }
    }
  if (db.hasTable('trajectory_metadata_blob'))
    for (const r of db.rows({ table: 'trajectory_metadata_blob', columns: ['data'] })) {
      const cwd = uriPath(pbStr(pbGet(bytes(r.data), [1, 1])[0]) ?? '')
      if (cwd) ctx.agentCwds.add(cwd)
    }
  const steps: {
    idx: number
    type: number
    status: number
    meta?: Uint8Array
    payload?: Uint8Array
  }[] = []
  for (const r of db.rows({
    table: 'steps',
    columns: ['idx', 'step_type', 'status', 'metadata', 'step_payload'],
  })) {
    const type = num(r.step_type) ?? 0
    const status = num(r.status) ?? 0
    const keep = type === USER_INPUT || type === PLANNER_RESPONSE
    steps.push({
      idx: num(r.idx) ?? 0,
      type,
      status,
      meta: bytes(r.metadata),
      payload: keep ? bytes(r.step_payload) : undefined,
    })
  }
  steps.sort((a, b) => a.idx - b.idx)
  let interrupted = false
  let last: [number, number] | undefined
  for (const st of steps) {
    const sec = pbNum(pbGet(st.meta, [1, 1])[0])
    const t: [number, number] | undefined =
      sec !== undefined && sec > 0 ? [sec, machineOffset(sec)] : last
    if (!t) continue
    last = t
    const [at, offset] = t
    if (st.type === USER_INPUT) {
      interrupted = false
      if (!s.human) continue
      const input = pbGet(st.payload, [19])[0]
      if (!(input instanceof Uint8Array)) continue
      let tx = pbStr(pbGet(input, [2])[0])?.trim()
      if (!tx)
        tx = pbGet(input, [3, 1])
          .map(pbStr)
          .filter((x): x is string => !!x)
          .join('\n')
          .trim()
      if (tx) s.events.push({ kind: 'human', at, offset, text: tx })
    } else if (st.type === PLANNER_RESPONSE) {
      const ev = { kind: 'reply' as const, at, offset, model: '' }
      s.events.push(ev)
      pending.push({ ev, enumId: pbNum(pbGet(st.meta, [9, 1])[0]) })
      for (const call of pbGet(st.payload, [20, 7])) {
        if (!(call instanceof Uint8Array)) continue
        const name = pbStr(pbGet(call, [2])[0])
        if (name) s.events.push({ kind: 'tool', at, offset, name })
      }
    }
    if (st.status === CANCELLED && !interrupted) {
      interrupted = true
      s.events.push({ kind: 'interrupt', at, offset })
    }
  }
  return s
}

export const antigravity: AgentAdapter = {
  agent: AGENT.antigravity,
  async read(ctx): Promise<AgentSourceData> {
    const sessions: AgentSession[] = []
    const seen = new Seen()
    const models = new Map<number, string>()
    const pending: Pending[] = []
    try {
      for (const app of ['antigravity-ide', 'antigravity', 'antigravity-cli']) {
        const dir = join(ctx.home, '.gemini', app, 'conversations')
        for (const e of await list(dir)) {
          if (!e.file || !e.name.endsWith('.db')) continue
          const id = basename(e.name, '.db')
          if (!seen.first(id)) continue
          const db = await openDb(e.path, sqliteBackend(ctx))
          if (!db) {
            ctx.warn('other', 'Antigravity conversations could not be read')
            continue
          }
          try {
            if (db.hasTable('steps')) sessions.push(readConversation(ctx, id, db, models, pending))
          } catch {
            ctx.warn('other', 'Antigravity conversations could not be read')
          } finally {
            db.close()
          }
        }
      }
    } catch {
      ctx.warn('other', 'Antigravity conversations could not be read')
    }
    for (const p of pending) if (p.enumId !== undefined) p.ev.model = models.get(p.enumId) ?? ''
    return { sessions, history: [] }
  },
}
