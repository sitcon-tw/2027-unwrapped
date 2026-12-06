// GitHub Copilot Chat in VS Code (and its forks) adapter.
//
// The chat model belongs to VS Code core. Every VS Code-family app keeps chat sessions under
// <User>/workspaceStorage/<id>/chatSessions/<sessionId>.jsonl (legacy <sessionId>.json),
// <User>/globalStorage/emptyWindowChatSessions/ (no folder open) and
// <User>/globalStorage/transferredChatSessions/. <User> is <app>/User under each OS's config dir
// for Code, Code - Insiders, VSCodium and the forks (Cursor, Windsurf, Kiro, Trae, Antigravity,
// Positron): a fork that stores Copilot chatSessions counts as Copilot. Remote servers
// (~/.vscode-server/data/User, ...) and $VSCODE_PORTABLE/user-data/User are checked too.
//
// .jsonl files are an ObjectMutationLog: {kind:0,v} initial state, {kind:1,k,v} set,
// {kind:2,k,v,i} push (truncate to i first), {kind:3,k} delete. They are replayed in order.
// VS Code keeps the old .json beside a migrated .jsonl, so sessions are deduplicated by sessionId
// (.jsonl read first) and requests by requestId.
//
// Per request: human = message.text, unless the request is system-initiated
// (isSystemInitiated, or any requestSource such as agentMerge): such requests are skipped whole.
// A bare slash command (`/clear`) is not kept as typed text. Replies: one per
// result.metadata.toolCallRounds entry (one per LLM call in agent mode), else one when the
// response has any part; model = modelId with the "copilot/" vendor prefix removed (fallback
// inputState.selectedModel). Tools: response parts of kind toolInvocationSerialized (toolId),
// else toolCallRounds[].toolCalls[].name; deduplicated by toolCallId. Interrupt: modelState.value
// == 2 (Cancelled), legacy isCanceled, or errorDetails.code "canceled". Plan: a request whose mode
// is the Plan agent (modeInfo telemetryModeName/telemetryModeId "plan", or an inputState mode
// whose id or name is "plan"), or a planReview response part. Ask/Edit/Agent are not plan.
// cwd: workspaceStorage/<id>/workspace.json `folder` (file:// URIs only) or workingDirectory.
//
// Never read: response text, thinking, tool inputs/outputs (toolSpecificData, resultDetails,
// arguments), the rendered prompt with injected context, variableData, editedFileEvents, titles.
// The reviver drops those keys; mutation ops targeting them are ignored.
//
// Not counted here: VS Code's 2026 "agent host" sessions run on the Copilot CLI engine
// (~/.copilot/session-state with client_name vscode-agent-host). They are not in chatSessions.

import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { AGENT } from '../dicts'
import { lines, parseLine } from '../jsonl'
import type { CollectContext } from '../modules/types'
import type { AgentAdapter, AgentEvent, AgentSession, AgentSourceData } from './types'
import { arr, list, readJson, rec, type Rec, roots, Seen, str, when } from './util'

/** VS Code-family app directory names (under each OS's per-user config dir). */
export const VSCODE_APPS = [
  'Code',
  'Code - Insiders',
  'Code - OSS',
  'VSCodium',
  'VSCodium - Insiders',
  'Cursor',
  'Windsurf',
  'Windsurf - Next',
  'Kiro',
  'Trae',
  'Trae CN',
  'Antigravity',
  'Antigravity IDE',
  'Positron',
]

/** Remote-server data dirs (`~/<dir>/data/User`). */
const SERVER_DIRS = [
  '.vscode-server',
  '.vscode-server-insiders',
  '.vscodium-server',
  '.cursor-server',
  '.windsurf-server',
  '.kiro-server',
  '.trae-server',
  '.antigravity-server',
  '.positron-server',
]

/** Every `<app>/User` directory candidate for the given apps and server dirs, de-duplicated. */
export function userDirs(
  ctx: CollectContext,
  apps: readonly string[] = VSCODE_APPS,
  servers: readonly string[] = SERVER_DIRS,
): string[] {
  const out = new Set<string>()
  const bases = [...roots(ctx).config, ctx.env.VSCODE_APPDATA].filter((x): x is string => !!x)
  for (const base of bases) for (const app of apps) out.add(join(base, app, 'User'))
  for (const s of servers) out.add(join(ctx.home, s, 'data', 'User'))
  if (ctx.env.VSCODE_PORTABLE) out.add(join(ctx.env.VSCODE_PORTABLE, 'user-data', 'User'))
  return [...out]
}

/** A local filesystem path from a file:// URI or a plain absolute path; undefined otherwise. */
export function uriPath(v: unknown): string | undefined {
  const s = str(v)
  if (!s) return undefined
  if (s.startsWith('file://')) {
    try {
      return fileURLToPath(s)
    } catch {
      return undefined
    }
  }
  if (s.startsWith('/') || /^[A-Za-z]:[\\/]/.test(s)) return s
  return undefined
}

/** The folder a workspaceStorage entry belongs to (workspace.json `folder`). */
export async function workspaceFolder(dir: string): Promise<string | undefined> {
  const w = rec(await readJson(join(dir, 'workspace.json')))
  return uriPath(w?.folder)
}

/** Keys never needed, dropped wherever they appear. */
const DROP = new Set([
  'variableData',
  'editedFileEvents',
  'followups',
  'contentReferences',
  'codeCitations',
  'toolSpecificData',
  'resultDetails',
  'invocationMessage',
  'pastTenseMessage',
  'originMessage',
  'arguments',
  'renderedUserMessage',
  'renderedGlobalContext',
  'toolCallResults',
  'parts',
  'customTitle',
  'title',
  'repoData',
  'thinking',
  'input',
  'output',
  'generatedTitle',
  'attachments',
])

/** Drops forbidden keys, and string `value`/`response` (markdown and LLM text, never needed). */
function reviver(key: string, value: unknown): unknown {
  if (DROP.has(key)) return undefined
  if ((key === 'value' || key === 'response' || key === 'content') && typeof value === 'string')
    return undefined
  return value
}

const FORBIDDEN_PATH = (k: unknown[]) =>
  k.some((p) => typeof p === 'string' && (DROP.has(p) || p === 'content'))

type Path = (string | number)[]

function walkTo(root: Rec, path: Path, create: boolean): unknown {
  let cur: unknown = root
  for (let i = 0; i < path.length; i++) {
    const key = path[i]!
    const holder = cur as Record<string | number, unknown>
    if (holder === null || typeof holder !== 'object') return undefined
    let next = holder[key]
    if ((next === null || typeof next !== 'object') && create) {
      next = typeof path[i + 1] === 'number' ? [] : {}
      holder[key] = next
    }
    cur = next
  }
  return cur
}

/** Replays an ObjectMutationLog (.jsonl) into the final session state. */
async function replay(path: string): Promise<Rec | undefined> {
  let state: Rec | undefined
  for await (const line of lines(path)) {
    const op = parseLine(line, reviver)
    if (!op) continue
    const kind = op.kind
    if (kind === 0) {
      state = rec(op.v) ?? {}
      continue
    }
    if (!state) continue
    const k = arr(op.k).filter(
      (p): p is string | number => typeof p === 'string' || typeof p === 'number',
    )
    if (!k.length || FORBIDDEN_PATH(k)) continue
    const parent = walkTo(state, k.slice(0, -1), kind !== 3) as
      Record<string | number, unknown> | undefined
    if (!parent || typeof parent !== 'object') continue
    const last = k[k.length - 1]!
    if (kind === 1) parent[last] = op.v
    else if (kind === 2) {
      let target = parent[last]
      if (!Array.isArray(target)) {
        target = []
        parent[last] = target
      }
      const a = target as unknown[]
      if (typeof op.i === 'number' && op.i >= 0 && op.i < a.length) a.length = op.i
      if (Array.isArray(op.v)) for (const x of op.v) a.push(x)
    } else if (kind === 3) delete parent[last]
  }
  return state
}

const SLASH = /^\/[a-z][\w:-]*\s*$/i

function stripVendor(m: string): string {
  return m.startsWith('copilot/') ? m.slice('copilot/'.length) : m
}

const isPlan = (v: unknown) => {
  const s = str(v)
  if (!s) return false
  const base = s
    .split(/[\\/]/)
    .pop()!
    .replace(/\.(agent|chatmode|prompt)?\.?md$/i, '')
  return base.toLowerCase() === 'plan'
}

interface Shared {
  sessions: Seen
  requests: Seen
  calls: Seen
}

function toSession(
  state: Rec,
  fallbackId: string,
  cwd: string | undefined,
  ctx: CollectContext,
  seen: Shared,
): AgentSession | undefined {
  const id = str(state.sessionId) ?? fallbackId
  if (!seen.sessions.first(id)) return undefined
  const session: AgentSession = { agent: AGENT.copilot, id, human: true, plan: false, events: [] }
  const dir = cwd ?? uriPath(state.workingDirectory)
  if (dir) ctx.agentCwds.add(dir)
  const input = rec(state.inputState)
  const mode = rec(input?.mode)
  if (isPlan(mode?.id) || isPlan(mode?.name)) session.plan = true
  const selected = rec(input?.selectedModel)
  const fallbackModel = str(rec(selected?.metadata)?.id) ?? str(selected?.identifier) ?? ''
  let last = when(state.creationDate)
  for (const raw of arr(state.requests)) {
    const r = rec(raw)
    if (!r) continue
    if (!seen.requests.first(str(r.requestId))) continue
    if (r.isSystemInitiated === true || r.requestSource != null) continue
    const t = when(r.timestamp) ?? last
    if (!t) continue
    last = t
    const [at, offset] = t
    const ev = (e: AgentEvent) => session.events.push(e)
    const info = rec(r.modeInfo)
    if (isPlan(info?.telemetryModeName) || isPlan(info?.telemetryModeId) || isPlan(info?.modeId))
      session.plan = true
    const text = str(rec(r.message)?.text)
    if (text !== undefined && text.trim() !== '' && !SLASH.test(text.trim()))
      ev({ kind: 'human', at, offset, text })
    const result = rec(r.result)
    const state2 = rec(r.modelState)
    const done = when(r.responseTimestamp) ?? when(state2?.completedAt) ?? t
    const model = stripVendor(str(r.modelId) ?? fallbackModel)
    const rounds = arr(rec(result?.metadata)?.toolCallRounds)
    const parts = arr(r.response)
    const replies = rounds.length || (parts.length ? 1 : 0)
    for (let i = 0; i < replies; i++) ev({ kind: 'reply', at: done[0], offset: done[1], model })
    let tools = 0
    for (const p of parts) {
      const part = rec(p)
      if (!part) continue
      if (part.kind === 'planReview') session.plan = true
      if (part.kind !== 'toolInvocationSerialized' && part.kind !== 'toolInvocation') continue
      const name = str(part.toolId)
      if (!name || !seen.calls.first(str(part.toolCallId))) continue
      const w = when(part.startedAt) ?? t
      ev({ kind: 'tool', at: w[0], offset: w[1], name })
      tools++
    }
    if (!tools)
      for (const round of rounds)
        for (const c of arr(rec(round)?.toolCalls)) {
          const call = rec(c)
          const name = str(call?.name)
          if (!name || !seen.calls.first(str(call?.id))) continue
          ev({ kind: 'tool', at, offset, name })
        }
    if (
      state2?.value === 2 ||
      r.isCanceled === true ||
      str(rec(result?.errorDetails)?.code) === 'canceled'
    )
      ev({ kind: 'interrupt', at: done[0], offset: done[1] })
  }
  return session
}

interface File {
  path: string
  id: string
  jsonl: boolean
  cwd?: string
}

async function sessionFiles(dir: string, cwd: string | undefined, out: File[]): Promise<void> {
  for (const e of await list(dir)) {
    if (!e.file) continue
    const m = /^(.+)\.(jsonl|json)$/.exec(e.name)
    if (!m) continue
    out.push({ path: e.path, id: m[1]!, jsonl: m[2] === 'jsonl', cwd })
  }
}

async function isDir(p: string): Promise<boolean> {
  try {
    return (await stat(p)).isDirectory()
  } catch {
    return false
  }
}

export const vscodeCopilot: AgentAdapter = {
  agent: AGENT.copilot,
  async read(ctx): Promise<AgentSourceData> {
    const files: File[] = []
    for (const user of userDirs(ctx)) {
      if (!(await isDir(user))) continue
      try {
        for (const ws of await list(join(user, 'workspaceStorage'))) {
          if (!ws.dir) continue
          const chat = join(ws.path, 'chatSessions')
          if (!(await isDir(chat))) continue
          await sessionFiles(chat, await workspaceFolder(ws.path), files)
        }
        await sessionFiles(join(user, 'globalStorage', 'emptyWindowChatSessions'), undefined, files)
        await sessionFiles(join(user, 'globalStorage', 'transferredChatSessions'), undefined, files)
      } catch {
        ctx.warn('other', 'VS Code Copilot sessions could not be read')
      }
    }
    // .jsonl (current) before .json (pre-migration copy): the first copy of a sessionId wins.
    files.sort((a, b) => Number(b.jsonl) - Number(a.jsonl))
    const seen: Shared = { sessions: new Seen(), requests: new Seen(), calls: new Seen() }
    const sessions: AgentSession[] = []
    for (const f of files) {
      try {
        const state = f.jsonl ? await replay(f.path) : rec(await readJson(f.path, reviver))
        if (!state) continue
        const s = toSession(state, f.id, f.cwd, ctx, seen)
        if (s) sessions.push(s)
      } catch {
        ctx.warn('other', 'VS Code Copilot sessions could not be read')
      }
    }
    return { sessions, history: [] }
  },
}
