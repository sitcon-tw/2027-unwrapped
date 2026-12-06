// Gemini CLI adapter (google-gemini/gemini-cli).
//
// Reads <geminiDir>/tmp/<projectId>/chats/session-*.jsonl (current) and session-*.json (legacy
// single ConversationRecord), where geminiDir is $GEMINI_CLI_HOME/.gemini or ~/.gemini, plus the
// macOS seatbelt runtime dir ~/.cache/.gemini. <projectId> is a slug (projects.json) or, before
// the migration, sha256(cwd); `.project_root` in it holds the cwd. Subagent recordings live in
// chats/<parentSessionId>/<id>.jsonl and are non-human sessions.
//
// JSONL lines: a metadata header {sessionId, kind, …}, message records {id, timestamp, type,
// content, displayContent?, model?, toolCalls?}, `$set` (metadata, or a full `messages`
// checkpoint), `$patch` and `$rewindTo`. A message id can be written again with new content, so
// the last version per id wins (in first-seen order). Patches only touch content and tool
// results, so they are ignored; rewound messages were really sent, so they still count.
// A resumed legacy .json is copied whole into a .jsonl with the same ids: messages are
// deduplicated on (sessionId, id) across files.
//
// Human prompts: type 'user' records without a functionResponse part (tool results go through
// the same record type), minus slash/help commands, injected <session_context>/<hook_context>
// and the automatic "Please continue.". displayContent (the text as typed) wins over content
// (with @file expansions). Replies: type 'gemini', model from `model`. Tools: toolCalls[].name;
// a cancelled tool call marks an interrupt; enter/exit_plan_mode marks plan mode.
//
// Sessions are deleted after 30 days by default, so the timestamps of logs.json (every prompt
// line the user typed, kept forever) go to `history`. Its `message` text is reduced to a
// slash-command flag by the reviver and never kept.
//
// Never read: tool args and results, function responses, thoughts, summaries, the memory
// scratchpad, inline file data. The reviver drops those keys wherever they appear.

import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'

import { AGENT } from '../dicts'
import { lines, parseLine } from '../jsonl'
import type { CollectContext } from '../modules/types'
import type { AgentAdapter, AgentEvent, AgentSession, AgentSourceData } from './types'
import { arr, list, readJson, rec, type Rec, Seen, str, when } from './util'

const DROP_KEYS = new Set([
  'args',
  'result',
  'resultDisplay',
  'response',
  'thoughts',
  'summary',
  'memoryScratchpad',
  'inlineData',
  'fileData',
  'executableCode',
  'codeExecutionResult',
  'description',
])

const reviver = (key: string, value: unknown): unknown => (DROP_KEYS.has(key) ? undefined : value)

/** Typed text the CLI handles itself or injects (isIgnoredUserContent, CONTINUE_PROMPT_TEXT). */
const IGNORED = /^(\/|\?|<session_context>|<hook_context>)/
const CONTINUE = 'Please continue.'

/** Text of a Gemini PartListUnion; undefined when it holds a function response. */
function partsText(v: unknown): string | undefined {
  if (typeof v === 'string') return v
  const parts = Array.isArray(v) ? v : rec(v) ? [v] : []
  const out: string[] = []
  for (const p of parts) {
    if (typeof p === 'string') {
      out.push(p)
      continue
    }
    const r = rec(p)
    if (!r) continue
    if (r.functionResponse !== undefined || r.functionCall !== undefined) return undefined
    if (r.thought === true) continue
    if (typeof r.text === 'string') out.push(r.text)
  }
  return out.join('')
}

function isToolResult(v: unknown): boolean {
  const parts = Array.isArray(v) ? v : [v]
  return parts.some((p) => rec(p)?.functionResponse !== undefined)
}

/** The human text of a user record, or undefined when it is not a typed prompt. */
export function geminiHumanText(m: Rec): string | undefined {
  if (m.type !== 'user' || isToolResult(m.content)) return undefined
  const text = partsText(m.displayContent ?? m.content) ?? partsText(m.content)
  if (text === undefined) return undefined
  const t = text.trim()
  if (t === '' || t === CONTINUE || IGNORED.test(t)) return undefined
  return text
}

export interface GeminiShared {
  agent: number
  sessions: Map<string, AgentSession>
  messages: Seen
  tools: Seen
}

/** Messages of one chat file (last version per id, first-seen order) plus its header. */
async function readChat(
  path: string,
): Promise<{ sessionId?: string; kind?: string; messages: Rec[] }> {
  const byId = new Map<string, Rec>()
  const upsert = (m: unknown) => {
    const r = rec(m)
    const id = r && str(r.id)
    if (r && id && typeof r.type === 'string') byId.set(id, r)
  }
  let sessionId: string | undefined
  let kind: string | undefined
  if (path.endsWith('.json')) {
    const doc = rec(await readJson(path, reviver))
    if (!doc) return { messages: [] }
    sessionId = str(doc.sessionId)
    kind = str(doc.kind)
    for (const m of arr(doc.messages)) upsert(m)
    return { sessionId, kind, messages: [...byId.values()] }
  }
  for await (const line of lines(path)) {
    const r = parseLine(line, reviver)
    if (!r) continue
    if (r.$set !== undefined) {
      const set = rec(r.$set)
      if (set) {
        for (const m of arr(set.messages)) upsert(m)
        if (!sessionId) sessionId = str(set.sessionId)
        if (!kind) kind = str(set.kind)
      }
      continue
    }
    if (r.$patch !== undefined || r.$rewindTo !== undefined) continue
    if (typeof r.id === 'string' && typeof r.type === 'string') {
      upsert(r)
      continue
    }
    if (!sessionId && typeof r.sessionId === 'string') {
      sessionId = r.sessionId
      kind = str(r.kind)
      for (const m of arr(r.messages)) upsert(m) // partial metadata record with history
    }
  }
  return { sessionId, kind, messages: [...byId.values()] }
}

/**
 * Read one Gemini-format chat file into `shared.sessions` (shared with Qwen Code's legacy
 * Gemini-fork files). A second file of the same session adds only messages not seen yet.
 */
export async function readGeminiChat(
  path: string,
  fallbackId: string,
  subagent: boolean,
  shared: GeminiShared,
): Promise<void> {
  const chat = await readChat(path)
  const sid = chat.sessionId ?? fallbackId
  const human = !subagent && chat.kind !== 'subagent'
  let session = shared.sessions.get(sid)
  if (!session) {
    session = { agent: shared.agent, id: sid, human, plan: false, events: [] }
    shared.sessions.set(sid, session)
  }
  const ev = (e: AgentEvent) => session.events.push(e)
  for (const m of chat.messages) {
    if (!shared.messages.first(`${sid}\0${str(m.id)}`)) continue
    const w = when(m.timestamp)
    if (!w) continue
    const [at, offset] = w
    if (m.type === 'user') {
      if (!session.human) continue
      const text = geminiHumanText(m)
      if (text !== undefined) ev({ kind: 'human', at, offset, text })
    } else if (m.type === 'gemini') {
      ev({ kind: 'reply', at, offset, model: str(m.model) ?? '' })
      let cancelled = false
      for (const c of arr(m.toolCalls)) {
        const tc = rec(c)
        const name = tc && str(tc.name)
        if (!tc || !name) continue
        if (!shared.tools.first(`${sid}\0${str(tc.id) ?? ''}\0${name}`)) continue
        const tw = when(tc.timestamp) ?? w
        ev({ kind: 'tool', at: tw[0], offset: tw[1], name })
        if (name === 'enter_plan_mode' || name === 'exit_plan_mode') session.plan = true
        if (tc.status === 'cancelled') cancelled = true
      }
      if (cancelled) ev({ kind: 'interrupt', at, offset })
    }
  }
}

async function readText(path: string): Promise<string | undefined> {
  try {
    const s = await stat(path)
    if (!s.isFile() || s.size > 64 * 1024) return undefined
    return (await readFile(path, 'utf8')).trim() || undefined
  } catch {
    return undefined
  }
}

/** logs.json reviver: the typed line becomes a slash-command flag, its text is never kept. */
const logsReviver = (key: string, value: unknown): unknown =>
  key === 'message'
    ? typeof value === 'string' && IGNORED.test(value.trim())
      ? 'command'
      : 'prompt'
    : value

export function geminiRoots(ctx: CollectContext): string[] {
  const base = ctx.env.GEMINI_CLI_HOME || ctx.home
  return [join(base, '.gemini'), join(base, '.cache', '.gemini')]
}

/** chats/*.jsonl before *.json, so a resumed legacy copy adds nothing new. */
function chatOrder(a: string, b: string): number {
  const ka = a.endsWith('.jsonl') ? 0 : 1
  const kb = b.endsWith('.jsonl') ? 0 : 1
  return ka - kb || (a < b ? -1 : a > b ? 1 : 0)
}

export const geminiCli: AgentAdapter = {
  agent: AGENT.geminiCli,
  async read(ctx): Promise<AgentSourceData> {
    const shared: GeminiShared = {
      agent: AGENT.geminiCli,
      sessions: new Map(),
      messages: new Seen(),
      tools: new Seen(),
    }
    const history: [number, number][] = []
    const prompts = new Seen()
    for (const root of geminiRoots(ctx)) {
      let cwdBySlug = new Map<string, string>()
      const reg = rec(rec(await readJson(join(root, 'projects.json')))?.projects)
      if (reg) {
        cwdBySlug = new Map(
          Object.entries(reg).flatMap(([cwd, slug]) =>
            typeof slug === 'string' ? [[slug, cwd] as [string, string]] : [],
          ),
        )
      }
      for (const project of await list(join(root, 'tmp'))) {
        if (!project.dir) continue
        try {
          const cwd =
            (await readText(join(project.path, '.project_root'))) ?? cwdBySlug.get(project.name)
          const chats = join(project.path, 'chats')
          const entries = await list(chats)
          const files = entries
            .filter((e) => e.file && /^session-.*\.jsonl?$/.test(e.name))
            .map((e) => e.name)
            .sort(chatOrder)
          for (const f of files) {
            await readGeminiChat(join(chats, f), f.replace(/\.jsonl?$/, ''), false, shared)
          }
          for (const d of entries) {
            if (!d.dir) continue
            for (const f of await list(d.path)) {
              if (!f.file || !/\.jsonl?$/.test(f.name)) continue
              await readGeminiChat(f.path, `${d.name}/${f.name}`, true, shared)
            }
          }
          if (cwd && files.length > 0) ctx.agentCwds.add(cwd)
        } catch {
          ctx.warn('other', 'Gemini CLI sessions could not be read')
        }
        try {
          for (const e of arr(await readJson(join(project.path, 'logs.json'), logsReviver))) {
            const r = rec(e)
            if (!r || r.type !== 'user' || r.message !== 'prompt') continue
            if (!prompts.first(`${str(r.sessionId) ?? ''}\0${String(r.messageId)}`)) continue
            const w = when(r.timestamp)
            if (w) history.push(w)
          }
        } catch {
          ctx.warn('other', 'Gemini CLI prompt log could not be read')
        }
      }
    }
    return { sessions: [...shared.sessions.values()], history }
  },
}
