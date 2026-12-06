// Cline adapter, plus the Cline-style task-folder reader that Roo Code and the pre-v7 Kilo Code
// extension share (roo.ts, kilo-ext.ts).
//
// Two storage generations, read in this order with session/task ids deduplicated across them:
//
// - SDK sessions (current; every Cline frontend: cli, vscode, jetbrains, desktop, kanban, ...):
//   $CLINE_DB_DATA_DIR (default <data>/db)/sessions.db table `sessions`, and per session
//   $CLINE_SESSION_DATA_DIR (default <data>/sessions)/<id>/<id>.json (manifest) +
//   <id>.messages.json (+ teammate transcripts <agent>__<suffix>.messages.json). <data> is
//   $CLINE_DATA_DIR, else $CLINE_DIR/data, else ~/.cline/data. Human prompts: role 'user'
//   messages with text and no tool_result block; replies: role 'assistant' (model modelInfo.id,
//   else the session model); tools: tool_use names. Subagent/teammate sessions (source
//   'subagent', is_subagent, parent_session_id, agent != 'lead') and non-interactive CLI runs
//   are human: false. A session whose status is 'cancelled' gets one interrupt at its end
//   (unverified: the SDK has no per-turn abort marker).
// - Legacy task folders: <VS Code-family>/User/globalStorage/saoudrizwan.claude-dev/tasks/<id>/
//   and <data>/tasks/<id>/: ui_messages.json (+ task_metadata.json model_usage for models, and
//   state/taskHistory.json beside tasks/ for the cwd). Human: say 'task', say 'user_feedback'
//   (and for Roo/Kilo, whose first prompt is a say 'text', the first message). Replies: say
//   'api_req_started' (interrupt when its cancelReason is 'user_cancelled'). Tools: ask/say
//   'tool' JSON `tool`, 'command' (execute_command), 'use_mcp_server' (mcp__<server>__<tool>),
//   browser actions, new_task, followup, completion_result. Plan: ask 'plan_mode_respond' or
//   modelInfo.mode 'plan'.
//
// Typed messages that are only a Cline slash command (/newtask, /smol, /compact, /newrule,
// /reportbug, /deep-planning, /explain-changes, or a /<workflow>.md) are dropped.
//
// Never read: tool inputs and results (the reviver collapses tool_use/tool_result/thinking/
// image/file blocks to their type and name), the system prompt, session prompt/title/usage,
// api_conversation_history.json (Cline), the api_req_started request text, checkpoints, images.

import { readFile, stat } from 'node:fs/promises'
import { dirname, isAbsolute, join } from 'node:path'

import { MAX_FILE_BYTES } from '../jsonl'
import type { CollectContext } from '../modules/types'
import { AGENT } from '../dicts'
import { num, openDb, text, type Db } from '../sqlite'
import { parseJson, sqliteBackend } from './db-util'
import type { AgentAdapter, AgentEvent, AgentSession, AgentSourceData } from './types'
import { arr, exists, list, readJson, rec, roots, Seen, str, when, type Rec } from './util'

// ------------------------------------------------------------------------------ shared helpers

/** VS Code-family app dirs (under each per-OS config root) whose User/ may hold extensions. */
export const VSCODE_FORKS = [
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
  'Void',
]

/** Remote/server installs: <home>/<dir>/data/User. */
const SERVER_DIRS = [
  '.vscode-server',
  '.vscode-server-insiders',
  '.vscodium-server',
  '.cursor-server',
  '.windsurf-server',
  '.kiro-server',
  '.antigravity-server',
  '.positron-server',
]

/** Every globalStorage/<extension> dir an extension might have written to, all OSes. */
export function globalStorageDirs(ctx: CollectContext, extension: string): string[] {
  const out = new Set<string>()
  for (const r of roots(ctx).config)
    for (const fork of VSCODE_FORKS) out.add(join(r, fork, 'User', 'globalStorage', extension))
  for (const s of SERVER_DIRS)
    out.add(join(ctx.home, s, 'data', 'User', 'globalStorage', extension))
  return [...out]
}

/** Cline slash commands; a typed message that starts with one is a command, not a prompt. */
const SLASH = new Set([
  'newtask',
  'smol',
  'compact',
  'newrule',
  'reportbug',
  'deep-planning',
  'explain-changes',
  'subagent',
])

export function isSlashCommand(t: string): boolean {
  const m = /^\/([\w.-]+)(\s|$)/.exec(t.trim())
  return !!m && (SLASH.has(m[1]!.toLowerCase()) || /\.md$/i.test(m[1]!))
}

/** Content blocks reduced to what may be read: type, name (tool_use) and text (text blocks). */
const BLOCK_TYPES = new Set([
  'tool_use',
  'tool_result',
  'thinking',
  'redacted_thinking',
  'image',
  'file',
  'document',
])

/** Keys dropped wherever they appear in Cline JSON. */
const FORBIDDEN = new Set([
  'input',
  'arguments',
  'args',
  'output',
  'result',
  'system_prompt',
  'systemPrompt',
  'prompt',
  'title',
  'usage',
  'metrics',
  'images',
  'files',
  'reasoning',
  'checkpoint',
  'contextCondense',
  'context',
  'request',
  'files_in_context',
  'environment_history',
  'task',
])

export function clineReviver(key: string, value: unknown): unknown {
  if (FORBIDDEN.has(key)) return undefined
  const r = rec(value)
  if (r && typeof r.type === 'string' && BLOCK_TYPES.has(r.type))
    return r.type === 'tool_use' ? { type: r.type, name: r.name } : { type: r.type }
  return value
}

/** Parse a JSON text field keeping only the named top-level keys. */
function pick(textValue: unknown, keys: readonly string[]): Rec | undefined {
  if (typeof textValue !== 'string' || textValue[0] !== '{') return undefined
  const keep = new Set(['', ...keys])
  try {
    return rec(JSON.parse(textValue, (k, v: unknown) => (keep.has(k) ? v : undefined)))
  } catch {
    return undefined
  }
}

// ------------------------------------------------------------------------- legacy task folders

export interface TaskInfo {
  cwd?: string
  model?: string
  human?: boolean
  plan?: boolean
}

export interface TaskOptions {
  agent: number
  /** Models for Roo/Kilo replies come from <model> tags in api_conversation_history.json. */
  modelTags: boolean
}

/** Ordered <model>…</model> tags from api_conversation_history.json; nothing else is kept. */
async function modelTags(path: string): Promise<string[]> {
  try {
    const s = await stat(path)
    if (!s.isFile() || s.size > MAX_FILE_BYTES) return []
    const raw = await readFile(path, 'utf8')
    const out: string[] = []
    for (const m of raw.matchAll(/<model>([^<\\\n]{1,120})<\/model>/g)) out.push(m[1]!.trim())
    return out
  } catch {
    return []
  }
}

/** One Cline-style task folder; undefined when it has no ui_messages.json. */
export async function readTaskDir(
  dir: string,
  id: string,
  info: TaskInfo,
  opts: TaskOptions,
  ctx: CollectContext,
): Promise<AgentSession | undefined> {
  const msgs = await readJson(join(dir, 'ui_messages.json'), clineReviver)
  if (!Array.isArray(msgs)) return undefined
  const s: AgentSession = {
    agent: opts.agent,
    id,
    human: info.human ?? true,
    plan: info.plan ?? false,
    events: [],
  }
  if (info.cwd) ctx.agentCwds.add(info.cwd)
  const meta = rec(await readJson(join(dir, 'task_metadata.json'), clineReviver))
  const usage = arr(meta?.model_usage)
    .map(rec)
    .filter((u): u is Rec => !!u && typeof u.ts === 'number')
    .sort((a, b) => (a.ts as number) - (b.ts as number))
  if (usage.some((u) => u.mode === 'plan')) s.plan = true
  const tags = opts.modelTags ? await modelTags(join(dir, 'api_conversation_history.json')) : []
  let replies = 0
  const modelAt = (ts: number, own: string | undefined): string => {
    if (own) return own
    let m: string | undefined
    for (const u of usage) if ((u.ts as number) <= ts) m = str(u.model_id) ?? m
    m ??= str(usage[0]?.model_id)
    if (!m && tags.length) m = tags[Math.min(replies, tags.length - 1)]
    return m ?? info.model ?? ''
  }
  msgs.forEach((raw, i) => {
    const m = rec(raw)
    if (!m || m.partial === true) return
    const t = when(m.ts)
    if (!t) return
    const [at, offset] = t
    const mi = rec(m.modelInfo)
    if (mi?.mode === 'plan') s.plan = true
    const say = str(m.say)
    const ask = str(m.ask)
    const push = (e: AgentEvent) => s.events.push(e)
    const tool = (name: string) => push({ kind: 'tool', at, offset, name })
    if (say === 'task' || say === 'user_feedback' || (i === 0 && say === 'text')) {
      const tx = str(m.text)?.trim()
      if (s.human && tx && !isSlashCommand(tx)) push({ kind: 'human', at, offset, text: tx })
    } else if (say === 'api_req_started') {
      push({ kind: 'reply', at, offset, model: modelAt(m.ts as number, str(mi?.modelId)) })
      replies++
      if (pick(m.text, ['cancelReason'])?.cancelReason === 'user_cancelled')
        push({ kind: 'interrupt', at, offset })
    } else if (say === 'tool' || ask === 'tool') {
      const name = str(pick(m.text, ['tool'])?.tool)
      if (name) tool(name)
    } else if (say === 'command' || ask === 'command') {
      tool('execute_command')
    } else if (say === 'use_mcp_server' || ask === 'use_mcp_server') {
      const p = pick(m.text, ['serverName', 'toolName'])
      const server = str(p?.serverName)
      const name = str(p?.toolName)
      tool(server && name ? `mcp__${server}__${name}` : 'use_mcp_server')
    } else if (ask === 'browser_action_launch' || say === 'browser_action') {
      tool('browser_action')
    } else if (ask === 'new_task') {
      tool('new_task')
    } else if (ask === 'use_subagents' || say === 'use_subagents') {
      tool('use_subagents')
    } else if (ask === 'followup') {
      tool('ask_followup_question')
    } else if (say === 'completion_result') {
      tool('attempt_completion')
    } else if (ask === 'plan_mode_respond') {
      s.plan = true
      tool('plan_mode_respond')
    }
  })
  return s
}

/** HistoryItem[] from a taskHistory.json / _index.json, by id (prompt text dropped). */
export async function historyItems(path: string): Promise<Map<string, Rec>> {
  const out = new Map<string, Rec>()
  const j = await readJson(path, clineReviver)
  const r = rec(j)
  const items = Array.isArray(j)
    ? j
    : arr(r?.items ?? r?.entries ?? r?.tasks ?? r?.taskHistory ?? r?.history)
  for (const x of items) {
    const it = rec(x)
    const id = str(it?.id)
    if (it && id) out.set(id, it)
  }
  return out
}

// ----------------------------------------------------------------------------- Cline SDK store

interface Ids {
  sessions: Seen
}

function clineData(ctx: CollectContext) {
  const e = ctx.env
  const data = e.CLINE_DATA_DIR || join(e.CLINE_DIR || join(ctx.home, '.cline'), 'data')
  return {
    data,
    sessions: e.CLINE_SESSION_DATA_DIR || join(data, 'sessions'),
    db: e.CLINE_DB_DATA_DIR || join(data, 'db'),
  }
}

interface SdkSession {
  id: string
  source?: string
  human: boolean
  plan: boolean
  model?: string
  cwd?: string
  started?: unknown
  ended?: unknown
  status?: string
  messagesPath?: string
}

const truthy = (v: unknown) => v === 1 || v === true || v === '1' || v === 'true'
const falsy = (v: unknown) => v === 0 || v === false || v === '0' || v === 'false'

function sdkFromRow(r: Rec): SdkSession | undefined {
  const id = str(r.session_id)
  if (!id) return undefined
  const source = str(r.source)
  const meta = rec(r.metadata)
  const sub =
    source === 'subagent' ||
    truthy(r.is_subagent) ||
    !!str(r.parent_session_id) ||
    r.agent === 'subagent'
  const headless = source === 'cli' && falsy(r.interactive)
  return {
    id,
    source,
    human: !sub && !headless,
    plan: meta?.mode === 'plan' || r.mode === 'plan',
    model: str(r.model),
    cwd: str(r.cwd) || str(r.workspace_root),
    started: r.started_at,
    ended: r.ended_at,
    status: str(r.status),
    messagesPath: str(r.messages_path),
  }
}

const DB_COLUMNS = [
  'session_id',
  'source',
  'started_at',
  'ended_at',
  'status',
  'interactive',
  'model',
  'cwd',
  'workspace_root',
  'parent_session_id',
  'is_subagent',
  'metadata_json',
  'messages_path',
] as const

function readIndex(db: Db): SdkSession[] {
  const out: SdkSession[] = []
  for (const row of db.rows({ table: 'sessions', columns: DB_COLUMNS })) {
    const r: Rec = {}
    for (const c of DB_COLUMNS) {
      const v = row[c]
      r[c] = v instanceof Uint8Array ? text(v) : typeof v === 'bigint' ? num(v) : v
    }
    r.metadata = parseJson(str(r.metadata_json), clineReviver)
    delete r.metadata_json
    const s = sdkFromRow(r)
    if (s) out.push(s)
  }
  return out
}

/** Transcript events for one SDK messages file. */
async function sdkTranscript(
  ctx: CollectContext,
  s: SdkSession,
  path: string,
  id: string,
  forceSubagent: boolean,
): Promise<AgentSession | undefined> {
  const j = rec(await readJson(path, clineReviver))
  if (!j) return undefined
  const origin = rec(j.origin)
  const agentRole = str(j.agent)
  const human =
    s.human &&
    !forceSubagent &&
    (agentRole === undefined || agentRole === 'lead') &&
    origin?.source !== 'subagent' &&
    !str(origin?.parentThreadId)
  const out: AgentSession = {
    agent: AGENT.cline,
    id,
    human,
    plan: s.plan || origin?.mode === 'plan',
    events: [],
  }
  if (s.cwd) ctx.agentCwds.add(s.cwd)
  const fallback = when(s.started) ?? when(j.updated_at ?? j.updatedAt)
  const msgSeen = new Seen()
  for (const raw of arr(j.messages)) {
    const m = rec(raw)
    if (!m || !msgSeen.first(str(m.id))) continue
    const t = when(m.ts) ?? fallback
    if (!t) continue
    const [at, offset] = t
    const blocks =
      typeof m.content === 'string' ? [{ type: 'text', text: m.content }] : arr(m.content)
    if (m.role === 'user') {
      if (!out.human) continue
      if (blocks.some((b) => rec(b)?.type === 'tool_result')) continue
      const tx = cleanUserText(
        blocks
          .map(rec)
          .filter((b) => b?.type === 'text')
          .map((b) => str(b!.text) ?? '')
          .join('\n'),
      )
      if (tx && !isSlashCommand(tx)) out.events.push({ kind: 'human', at, offset, text: tx })
    } else if (m.role === 'assistant') {
      out.events.push({
        kind: 'reply',
        at,
        offset,
        model: str(rec(m.modelInfo)?.id) ?? s.model ?? '',
      })
      for (const b of blocks) {
        const r = rec(b)
        const name = r?.type === 'tool_use' ? str(r.name) : undefined
        if (name) out.events.push({ kind: 'tool', at, offset, name })
      }
    }
  }
  if (s.status === 'cancelled' && !forceSubagent) {
    const last = out.events.at(-1)
    const t = when(s.ended) ?? (last ? [last.at, last.offset] : undefined)
    if (t) out.events.push({ kind: 'interrupt', at: t[0], offset: t[1] })
  }
  return out
}

/** Strip SDK/extension wrappers around typed text; text that is only injected context is ''. */
function cleanUserText(t: string): string {
  let s = t.replace(/<environment_details>[\s\S]*?<\/environment_details>/g, '')
  s = s.replace(/<task_progress>[\s\S]*?<\/task_progress>/g, '')
  const wrap = /^\s*<(user_message|feedback|task)>([\s\S]*?)<\/\1>\s*$/.exec(s)
  if (wrap) s = wrap[2]!
  return s.trim()
}

async function readSdk(ctx: CollectContext, ids: Ids, out: AgentSession[]): Promise<void> {
  const dirs = clineData(ctx)
  const sessions = new Map<string, SdkSession>()
  const dbPath = join(dirs.db, 'sessions.db')
  if (await exists(dbPath)) {
    const db = await openDb(dbPath, sqliteBackend(ctx))
    if (!db) ctx.warn('other', 'Cline sessions could not be read')
    else
      try {
        if (db.hasTable('sessions')) for (const s of readIndex(db)) sessions.set(s.id, s)
      } catch {
        ctx.warn('other', 'Cline sessions could not be read')
      } finally {
        db.close()
      }
  }
  // Session dirs not in the index (or no index at all): their manifest has the same fields.
  for (const e of await list(dirs.sessions)) {
    if (!e.dir || sessions.has(e.name)) continue
    const man = rec(await readJson(join(e.path, `${e.name}.json`), clineReviver))
    const s = man && sdkFromRow({ ...man, session_id: str(man.session_id) ?? e.name })
    if (s) sessions.set(s.id, s)
    else if (await exists(join(e.path, `${e.name}.messages.json`)))
      sessions.set(e.name, { id: e.name, human: true, plan: false })
  }
  for (const s of [...sessions.values()].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (!ids.sessions.first(s.id)) continue
    try {
      const dir = join(dirs.sessions, s.id)
      let path = join(dir, `${s.id}.messages.json`)
      if (s.messagesPath && isAbsolute(s.messagesPath) && !(await exists(path)))
        path = s.messagesPath
      const lead = await sdkTranscript(ctx, s, path, s.id, false)
      if (lead) out.push(lead)
      for (const f of await list(dir)) {
        if (!f.file || !f.name.includes('__') || !f.name.endsWith('.messages.json')) continue
        const mate = await sdkTranscript(ctx, s, f.path, `${s.id}/${f.name}`, true)
        if (mate) out.push(mate)
      }
    } catch {
      ctx.warn('other', 'Cline sessions could not be read')
    }
  }
}

// --------------------------------------------------------------------------------- legacy tasks

/** Reads every <root>/<id>/ task folder (roots = .../tasks dirs), deduplicating ids. */
export async function readTaskRoots(
  ctx: CollectContext,
  taskRoots: string[],
  seen: Seen,
  opts: TaskOptions & {
    label: string
    /** Extra per-task info (history_item.json, index files). */
    info: (taskDir: string, id: string, index: Map<string, Rec>) => Promise<TaskInfo>
    /** History index for a tasks root. */
    index: (tasksRoot: string) => Promise<Map<string, Rec>>
    /** Skip a task id (already migrated elsewhere). */
    skip?: (id: string) => boolean
  },
  out: AgentSession[],
): Promise<void> {
  for (const root of taskRoots) {
    const entries = (await list(root)).filter((e) => e.dir && !e.name.startsWith('.'))
    if (!entries.length) continue
    const index = await opts.index(root)
    for (const e of entries) {
      if (opts.skip?.(e.name) || !seen.first(e.name)) continue
      try {
        const info = await opts.info(e.path, e.name, index)
        const s = await readTaskDir(e.path, e.name, info, opts, ctx)
        if (s) out.push(s)
      } catch {
        ctx.warn('other', `${opts.label} sessions could not be read`)
      }
    }
  }
}

async function clineIndex(tasksRoot: string): Promise<Map<string, Rec>> {
  return historyItems(join(dirname(tasksRoot), 'state', 'taskHistory.json'))
}

export const cline: AgentAdapter = {
  agent: AGENT.cline,
  async read(ctx): Promise<AgentSourceData> {
    const out: AgentSession[] = []
    const ids: Ids = { sessions: new Seen() }
    try {
      await readSdk(ctx, ids, out)
      const taskRoots = [
        join(clineData(ctx).data, 'tasks'),
        ...globalStorageDirs(ctx, 'saoudrizwan.claude-dev').map((d) => join(d, 'tasks')),
      ]
      await readTaskRoots(
        ctx,
        taskRoots,
        ids.sessions,
        {
          agent: AGENT.cline,
          modelTags: false,
          label: 'Cline',
          index: clineIndex,
          info: (_dir, id, index) => {
            const h = index.get(id)
            return Promise.resolve({
              cwd: str(h?.cwdOnTaskInitialization),
              model: str(h?.modelId),
            })
          },
        },
        out,
      )
    } catch {
      ctx.warn('other', 'Cline sessions could not be read')
    }
    return { sessions: out, history: [] }
  },
}
