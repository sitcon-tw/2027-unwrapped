// Cursor CLI (`cursor-agent` / `agent`) adapter.
//
// Transcripts: ${CURSOR_DATA_DIR:-~/.cursor}/projects/<slug>/agent-transcripts/ in three layouts:
// <id>.jsonl (or the older <id>.txt), <id>/<id>.jsonl, and subagents as other files under <id>/
// (including <id>/subagents/<sid>.jsonl). <slug> is the cwd with every non-alphanumeric run
// replaced by "-"; it is resolved back to a real directory by matching directory names (only
// names are listed, at most a bounded number of directories).
// JSONL lines are {role, message:{content:[text | tool_use{name} | tool_result | thinking]}},
// plus {"type":"turn_ended"}. The typed text is the <user_query>…</user_query> part of a user
// line; without one, the text left after removing <tag>…</tag> context blocks; a line holding
// only context or tool results is not typed. One reply per assistant line, tool names from
// tool_use blocks. The .txt layout (`user:` / `assistant:` blocks) yields prompts and replies.
//
// Chat store: ~/.cursor/chats/<md5(cwd)>/<agentId>/store.db. Only table `meta`, key '0' is
// read: hex or plain JSON {agentId, mode, lastUsedModel, createdAt (ms)}. It gives the model
// (per chat; transcripts have none), plan mode (mode "plan") and the start time. The `blobs`
// table (content-addressed message blobs) is never read, so chats with no transcript are not
// counted.
//
// Time: transcripts carry no timestamps except an optional <timestamp>…</timestamp> tag before
// the user query. Otherwise every event takes the last known time: the tag, else the chat's
// meta createdAt, else (last resort) the transcript file's mtime.
//
// Dedup: the Cursor IDE writes the same transcript layout for its composers. Ids that are
// composers in Cursor IDE's global store are skipped here (the IDE reader counts them); every
// other id counts once.
//
// Never read: tool inputs and results, thinking, assistant text, chat names, blobs.

import { stat } from 'node:fs/promises'
import { join, sep } from 'node:path'

import { AGENT } from '../dicts'
import { lines, parseLine } from '../jsonl'
import type { CollectContext } from '../modules/types'
import { openDb, text } from '../sqlite'
import { cursorComposerIds } from './cursor'
import { sqliteBackend } from './db-util'
import type { AgentAdapter, AgentEvent, AgentSession, AgentSourceData } from './types'
import { arr, list, rec, type Rec, Seen, str, when } from './util'

function reviver(this: unknown, key: string, value: unknown): unknown {
  if (key === 'input' || key === 'thinking' || key === 'signature' || key === 'output')
    return undefined
  const holder = this as Rec
  if (holder && typeof holder === 'object' && holder.type === 'tool_result' && key !== 'type')
    return undefined
  if (key === 'name' && holder && typeof holder === 'object' && 'agentId' in holder)
    return undefined
  return value
}

const QUERY = /<user_query>([\s\S]*?)<\/user_query>/
const STAMP = /<timestamp>([\s\S]*?)<\/timestamp>/
const BLOCK = /<([a-z_][\w-]*)(\s[^>]*)?>[\s\S]*?<\/\1>/gi
const SLASH = /^\/[a-z][\w:-]*\s*$/i

/** Typed text of a user turn and its optional timestamp tag. */
export function userQuery(raw: string): { text?: string; at?: [number, number] } {
  const ts = STAMP.exec(raw)
  const at = ts ? when(ts[1]!.trim()) : undefined
  const q = QUERY.exec(raw)
  let t = q ? q[1]! : raw.replace(BLOCK, '')
  t = t.trim()
  if (!t || SLASH.test(t)) return { at }
  return { text: t, at }
}

interface Meta {
  model: string
  plan: boolean
  createdAt?: [number, number]
}

function decodeMeta(v: unknown): Rec | undefined {
  let s = typeof v === 'string' ? v : v instanceof Uint8Array ? text(v) : ''
  s = s.trim()
  if (/^[0-9a-f]+$/i.test(s) && s.length % 2 === 0) s = Buffer.from(s, 'hex').toString('utf8')
  if (!s.startsWith('{')) return undefined
  try {
    return rec(JSON.parse(s, reviver))
  } catch {
    return undefined
  }
}

async function readMetas(ctx: CollectContext, root: string): Promise<Map<string, Meta>> {
  const out = new Map<string, Meta>()
  for (const ws of await list(join(root, 'chats'))) {
    if (!ws.dir) continue
    for (const chat of await list(ws.path)) {
      if (!chat.dir) continue
      const db = await openDb(join(chat.path, 'store.db'), sqliteBackend(ctx))
      if (!db) continue
      try {
        for (const r of db.rows({
          table: 'meta',
          columns: ['key', 'value'],
          prefix: { column: 'key', value: '0' },
        })) {
          if (text(r.key) !== '0') continue
          const m = decodeMeta(r.value)
          if (!m) continue
          out.set(str(m.agentId) ?? chat.name, {
            model: str(m.lastUsedModel) ?? '',
            plan: str(m.mode)?.toLowerCase() === 'plan',
            createdAt: when(m.createdAt),
          })
        }
      } catch {
        ctx.warn('other', 'Cursor CLI chats could not be read')
      } finally {
        db.close()
      }
    }
  }
  return out
}

const slugTokens = (s: string) => s.split(/[^a-zA-Z0-9]+/).filter(Boolean)

/** Resolves a project slug back to an existing directory, or undefined. */
async function resolveSlug(slug: string): Promise<string | undefined> {
  const tokens = slugTokens(slug)
  if (!tokens.length) return undefined
  let budget = 200
  const go = async (dir: string, rest: string[]): Promise<string | undefined> => {
    if (!rest.length) return dir
    if (--budget < 0) return undefined
    for (const e of await list(dir)) {
      if (!e.dir) continue
      const t = slugTokens(e.name)
      if (!t.length || t.length > rest.length) continue
      if (!t.every((x, i) => x === rest[i])) continue
      const hit = await go(e.path, rest.slice(t.length))
      if (hit) return hit
    }
    return undefined
  }
  if (sep === '\\') {
    const drive = tokens[0]!
    if (drive.length !== 1) return undefined
    return go(`${drive.toUpperCase()}:\\`, tokens.slice(1))
  }
  return go('/', tokens)
}

interface Transcript {
  id: string
  path: string
  human: boolean
  cwd?: string
}

async function mtime(path: string): Promise<[number, number] | undefined> {
  try {
    return when((await stat(path)).mtimeMs)
  } catch {
    return undefined
  }
}

async function readJsonl(t: Transcript, meta: Meta | undefined, s: AgentSession) {
  let last = meta?.createdAt
  let fallback: [number, number] | undefined
  const model = meta?.model ?? ''
  const pending: AgentEvent[] = []
  const time = async () => last ?? (fallback ??= await mtime(t.path))
  for await (const line of lines(t.path)) {
    const r = parseLine(line, reviver)
    if (!r) continue
    const role = r.role
    const content = rec(r.message)?.content
    const blocks = typeof content === 'string' ? [{ type: 'text', text: content }] : arr(content)
    if (role === 'user') {
      const raw = blocks
        .map((b) => (rec(b)?.type === 'text' ? (str(rec(b)?.text) ?? '') : ''))
        .join('\n')
      if (!raw.trim()) continue
      const q = userQuery(raw)
      if (q.at) last = q.at
      if (!q.text || !s.human) continue
      const w = await time()
      if (w) pending.push({ kind: 'human', at: w[0], offset: w[1], text: q.text })
    } else if (role === 'assistant') {
      const w = await time()
      if (!w) continue
      pending.push({ kind: 'reply', at: w[0], offset: w[1], model })
      for (const b of blocks) {
        const name = rec(b)?.type === 'tool_use' ? str(rec(b)?.name) : undefined
        if (name) pending.push({ kind: 'tool', at: w[0], offset: w[1], name })
      }
    }
  }
  s.events.push(...pending)
}

async function readTxt(t: Transcript, meta: Meta | undefined, s: AgentSession) {
  let last = meta?.createdAt ?? (await mtime(t.path))
  const model = meta?.model ?? ''
  let role: 'user' | 'assistant' | undefined
  let buf: string[] = []
  const flush = () => {
    if (role === 'user' && s.human) {
      const q = userQuery(buf.join('\n'))
      if (q.at) last = q.at
      if (q.text && last)
        s.events.push({ kind: 'human', at: last[0], offset: last[1], text: q.text })
    } else if (role === 'assistant' && last)
      s.events.push({ kind: 'reply', at: last[0], offset: last[1], model })
    buf = []
  }
  for await (const line of lines(t.path)) {
    const m = /^(user|assistant):\s?(.*)$/.exec(line)
    if (m) {
      flush()
      role = m[1] as 'user' | 'assistant'
      if (role === 'user') buf.push(m[2]!)
    } else if (role === 'user') buf.push(line)
  }
  flush()
}

async function transcripts(root: string): Promise<Transcript[]> {
  const out: Transcript[] = []
  for (const proj of await list(join(root, 'projects'))) {
    if (!proj.dir) continue
    const dir = join(proj.path, 'agent-transcripts')
    const entries = await list(dir)
    if (!entries.length) continue
    const cwd = await resolveSlug(proj.name)
    const names = new Set(entries.filter((e) => e.file).map((e) => e.name))
    for (const e of entries) {
      if (e.file) {
        const m = /^(.+)\.(jsonl|txt)$/.exec(e.name)
        if (!m) continue
        if (m[2] === 'txt' && names.has(`${m[1]}.jsonl`)) continue
        out.push({ id: m[1]!, path: e.path, human: true, cwd })
      } else if (e.dir) {
        for (const f of await list(e.path)) {
          if (f.file && f.name === `${e.name}.jsonl`) {
            if (!names.has(f.name)) out.push({ id: e.name, path: f.path, human: true, cwd })
          } else if (f.file && f.name.endsWith('.jsonl'))
            out.push({ id: `${e.name}/${f.name.slice(0, -6)}`, path: f.path, human: false, cwd })
          else if (f.dir && f.name === 'subagents')
            for (const g of await list(f.path))
              if (g.file && g.name.endsWith('.jsonl'))
                out.push({
                  id: `${e.name}/${g.name.slice(0, -6)}`,
                  path: g.path,
                  human: false,
                  cwd,
                })
        }
      }
    }
  }
  return out
}

export function cursorCliRoot(ctx: CollectContext): string {
  return ctx.env.CURSOR_DATA_DIR ?? join(ctx.home, '.cursor')
}

export const cursorCli: AgentAdapter = {
  agent: AGENT.cursor,
  async read(ctx): Promise<AgentSourceData> {
    const sessions: AgentSession[] = []
    try {
      const root = cursorCliRoot(ctx)
      const found = await transcripts(root)
      if (!found.length) return { sessions, history: [] }
      const metas = await readMetas(ctx, root)
      const ide = await cursorComposerIds(ctx)
      const seen = new Seen()
      for (const t of found) {
        const parent = t.id.split('/')[0]!
        if (ide.has(parent) || !seen.first(t.id)) continue
        const meta = metas.get(parent)
        const s: AgentSession = {
          agent: AGENT.cursor,
          id: t.id,
          human: t.human,
          plan: !!meta?.plan,
          events: [],
        }
        try {
          if (t.path.endsWith('.txt')) await readTxt(t, meta, s)
          else await readJsonl(t, meta, s)
        } catch {
          ctx.warn('other', 'Cursor CLI sessions could not be read')
          continue
        }
        if (!s.events.length) continue
        if (t.cwd) ctx.agentCwds.add(t.cwd)
        sessions.push(s)
      }
    } catch {
      ctx.warn('other', 'Cursor CLI sessions could not be read')
    }
    return { sessions, history: [] }
  },
}
