// Cursor IDE adapter.
//
// Main source: <Cursor>/User/globalStorage/state.vscdb, table cursorDiskKV (Cursor's own KV
// table; ItemTable is not read here). Two key prefixes only, read with prefix range scans so a
// multi-gigabyte database is never read whole:
// - `composerData:<composerId>`: one conversation. fullConversationHeadersOnly lists the bubbles
//   that count, in order (about a sixth of stored bubbles are orphans from edits/regenerations
//   and are skipped). Very old composers inline their bubbles in `conversation` instead.
//   createdAt (ms), unifiedMode/forceMode ("plan" = plan mode), workspaceIdentifier.uri.fsPath
//   or workspaceUri (cwd), modelConfig.modelName (fallback model).
// - `bubbleId:<composerId>:<bubbleId>`: type 1 = the person typed `text`; type 2 = AI output,
//   with modelInfo.modelName and toolFormerData {name, status}. Time: createdAt (ISO), else
//   timingInfo.clientRpcSendTime/clientSettleTime (ms), else the previous bubble's or the
//   composer's createdAt.
//
// Replies: Cursor splits one API message into several type-2 bubbles (text, then one per tool
// call) without marking the boundaries, so a reply is counted per type-2 bubble with text, plus
// one for a turn whose AI bubbles have no text at all. Tools: toolFormerData.name. Interrupt: a
// tool bubble whose status is "cancelled". Subagent composers (listed in another composer's
// subComposerIds, or carrying parentComposerId / isSubagent; field names unverified) are
// non-human. Older composers without a workspace field get their cwd from workspaceStorage:
// ItemTable key `composer.composerData` (allComposers[].composerId) + workspace.json.
//
// The pre-composer `aichat` ItemTable formats (2023-24) carry no timestamps and are not read.
//
// Never read: AI text, thinking, richText, tool params/rawArgs/results, code blocks, diffs,
// context, checkpoints, titles (composer `name`). The reviver drops those keys before any code
// can see them. No other table or key prefix is touched.

import { join } from 'node:path'

import { AGENT } from '../dicts'
import type { CollectContext } from '../modules/types'
import { type Db, openDb, text } from '../sqlite'
import { sqliteBackend } from './db-util'
import type { AgentAdapter, AgentEvent, AgentSession, AgentSourceData } from './types'
import { arr, list, rec, type Rec, Seen, str, when } from './util'
import { userDirs, uriPath, workspaceFolder } from './vscode-copilot'

const DROP = new Set([
  'richText',
  'codeBlocks',
  'context',
  'params',
  'rawArgs',
  'result',
  'thinking',
  'toolResults',
  'suggestedCodeBlocks',
  'diffsSinceLastApply',
  'attachedCodeChunks',
  'attachedFileCodeChunksUris',
  'userResponsesToSuggestedCodeBlocks',
  'fileDiffTrajectories',
  'originalFileStates',
  'newlyCreatedFiles',
  'codebaseContextChunks',
  'relevantFiles',
  'images',
  'capabilities',
  'capabilitiesRan',
  'interpreterResults',
  'lints',
  'recentlyViewedFiles',
  'humanChanges',
  'approximateLintErrors',
  'allThinkingBlocks',
  'summarizedComposers',
  'consoleLogs',
  'gitDiffs',
  'checkpoint',
  'text_description',
  'subtitle',
  'latestConversationSummary',
  'conversationSummary',
  'richTextDescription',
  'output',
  'input',
  'arguments',
])

/**
 * Drops forbidden keys; composer titles (`name` beside composerId); AI bubble text, which is
 * replaced by a has-text marker.
 */
function reviver(this: unknown, key: string, value: unknown): unknown {
  if (DROP.has(key)) return undefined
  const holder = this as Rec
  if (key === 'name' && holder && typeof holder === 'object' && 'composerId' in holder)
    return undefined
  if (key === 'text' && holder && typeof holder === 'object' && holder.type === 2)
    return typeof value === 'string' && value.trim() !== '' ? '1' : ''
  return value
}

function parse(v: unknown): Rec | undefined {
  const s = typeof v === 'string' ? v : v instanceof Uint8Array ? text(v) : ''
  if (!s || s[0] !== '{') return undefined
  try {
    return rec(JSON.parse(s, reviver))
  } catch {
    return undefined
  }
}

const SLASH = /^\/[a-z][\w:-]*\s*$/i

/** Cursor's `<app>/User` directories (desktop on every OS, plus the remote server). */
export function cursorUserDirs(ctx: CollectContext): string[] {
  return userDirs(ctx, ['Cursor'], ['.cursor-server'])
}

/** Composer ids in Cursor IDE's global store (keys only), for the Cursor CLI to skip. */
export async function cursorComposerIds(ctx: CollectContext): Promise<Set<string>> {
  const ids = new Set<string>()
  for (const user of cursorUserDirs(ctx)) {
    const db = await openDb(join(user, 'globalStorage', 'state.vscdb'), sqliteBackend(ctx))
    if (!db) continue
    try {
      for (const r of db.rows({
        table: 'cursorDiskKV',
        columns: ['key'],
        prefix: { column: 'key', value: 'composerData:' },
      }))
        ids.add(text(r.key).slice('composerData:'.length))
    } catch {
      // the Cursor reader reports unreadable stores
    } finally {
      db.close()
    }
  }
  return ids
}

/** composerId -> folder, from workspaceStorage ItemTable `composer.composerData`. */
async function workspaceMap(ctx: CollectContext, user: string): Promise<Map<string, string>> {
  const map = new Map<string, string>()
  for (const ws of await list(join(user, 'workspaceStorage'))) {
    if (!ws.dir) continue
    const db = await openDb(join(ws.path, 'state.vscdb'), sqliteBackend(ctx))
    if (!db) continue
    try {
      if (!db.hasTable('ItemTable')) continue
      let folder: string | undefined
      for (const r of db.rows({
        table: 'ItemTable',
        columns: ['key', 'value'],
        prefix: { column: 'key', value: 'composer.composerData' },
      })) {
        if (text(r.key) !== 'composer.composerData') continue
        const v = parse(r.value)
        for (const c of arr(v?.allComposers)) {
          const id = str(rec(c)?.composerId)
          if (!id) continue
          folder ??= (await workspaceFolder(ws.path)) ?? ''
          if (folder) map.set(id, folder)
        }
      }
    } catch {
      // optional cwd source
    } finally {
      db.close()
    }
  }
  return map
}

interface Bubble {
  type: number
  text: string
  at?: [number, number]
  model: string
  tool?: string
  cancelled: boolean
}

function bubble(b: Rec): Bubble {
  const timing = rec(b.timingInfo)
  const tf = rec(b.toolFormerData)
  const status = str(tf?.status) ?? str(rec(tf?.additionalData)?.status)
  return {
    type: typeof b.type === 'number' ? b.type : 0,
    text: str(b.text) ?? '',
    at: when(b.createdAt) ?? when(timing?.clientRpcSendTime) ?? when(timing?.clientSettleTime),
    model: str(rec(b.modelInfo)?.modelName) ?? '',
    tool: str(tf?.name),
    cancelled: status === 'cancelled',
  }
}

function events(composer: Rec, bubbles: Bubble[], s: AgentSession) {
  const fallbackModel = str(rec(composer.modelConfig)?.modelName) ?? ''
  let last = when(composer.createdAt) ?? when(composer.lastUpdatedAt)
  let turnReplies = 0
  let turnAi = false
  let turnAt: [number, number] | undefined
  let turnModel = ''
  const ev = (e: AgentEvent) => s.events.push(e)
  const closeTurn = () => {
    if (turnAi && turnReplies === 0 && turnAt)
      ev({ kind: 'reply', at: turnAt[0], offset: turnAt[1], model: turnModel })
    turnAi = false
    turnReplies = 0
    turnAt = undefined
  }
  for (const b of bubbles) {
    const t = b.at ?? last
    if (!t) continue
    last = t
    const [at, offset] = t
    if (b.type === 1) {
      closeTurn()
      const typed = b.text.trim()
      if (typed && !SLASH.test(typed)) ev({ kind: 'human', at, offset, text: b.text })
    } else if (b.type === 2) {
      const model = b.model || fallbackModel
      if (!turnAi) {
        turnAi = true
        turnAt = t
        turnModel = model
      }
      if (b.text) {
        ev({ kind: 'reply', at, offset, model })
        turnReplies++
      }
      if (b.tool) ev({ kind: 'tool', at, offset, name: b.tool })
      if (b.cancelled) ev({ kind: 'interrupt', at, offset })
    }
  }
  closeTurn()
}

async function readStore(
  ctx: CollectContext,
  db: Db,
  user: string,
  seen: Seen,
): Promise<AgentSession[]> {
  if (!db.hasTable('cursorDiskKV')) return []
  const composers = new Map<string, Rec>()
  const wanted = new Map<string, Set<string>>()
  const children = new Set<string>()
  for (const r of db.rows({
    table: 'cursorDiskKV',
    columns: ['key', 'value'],
    prefix: { column: 'key', value: 'composerData:' },
  })) {
    const id = text(r.key).slice('composerData:'.length)
    const c = parse(r.value)
    if (!id || !c || composers.has(id)) continue
    composers.set(id, c)
    const heads = arr(c.fullConversationHeadersOnly)
    if (heads.length)
      wanted.set(
        id,
        new Set(heads.map((h) => str(rec(h)?.bubbleId)).filter((x): x is string => !!x)),
      )
    for (const sub of arr(c.subComposerIds)) if (typeof sub === 'string') children.add(sub)
  }
  if (!composers.size) return []

  // One pass over bubbles (both backends stream it); only referenced bubbles are parsed.
  const found = new Map<string, Map<string, Bubble>>()
  if (wanted.size)
    for (const r of db.rows({
      table: 'cursorDiskKV',
      columns: ['key', 'value'],
      prefix: { column: 'key', value: 'bubbleId:' },
    })) {
      const key = text(r.key)
      const i = key.indexOf(':', 'bubbleId:'.length)
      if (i < 0) continue
      const cid = key.slice('bubbleId:'.length, i)
      const bid = key.slice(i + 1)
      if (!wanted.get(cid)?.has(bid)) continue
      const b = parse(r.value)
      if (!b) continue
      let m = found.get(cid)
      if (!m) found.set(cid, (m = new Map<string, Bubble>()))
      m.set(bid, bubble(b))
    }

  let folders: Map<string, string> | undefined
  const out: AgentSession[] = []
  for (const [id, c] of composers) {
    if (!seen.first(id)) continue
    const s: AgentSession = {
      agent: AGENT.cursor,
      id,
      human: !(
        children.has(id) ||
        typeof c.parentComposerId === 'string' ||
        c.isSubagent === true ||
        rec(c.subagentInfo) !== undefined
      ),
      plan: c.unifiedMode === 'plan' || c.forceMode === 'plan',
      events: [],
    }
    const heads = arr(c.fullConversationHeadersOnly)
    let bubbles: Bubble[]
    if (heads.length) {
      const m = found.get(id)
      const done = new Set<string>()
      bubbles = []
      for (const h of heads) {
        const bid = str(rec(h)?.bubbleId)
        const b = bid ? m?.get(bid) : undefined
        if (!b || done.has(bid!)) continue
        done.add(bid!)
        bubbles.push(b)
      }
    } else bubbles = arr(c.conversation).flatMap((b) => (rec(b) ? [bubble(rec(b)!)] : []))
    events(c, bubbles, s)
    if (!s.events.length) continue
    const wsId = rec(c.workspaceIdentifier)
    let cwd =
      str(rec(wsId?.uri)?.fsPath) ?? uriPath(c.workspaceUri) ?? uriPath(rec(wsId?.uri)?.external)
    if (!cwd) {
      folders ??= await workspaceMap(ctx, user)
      cwd = folders.get(id)
    }
    if (cwd) ctx.agentCwds.add(cwd)
    out.push(s)
  }
  return out
}

export const cursorIde: AgentAdapter = {
  agent: AGENT.cursor,
  async read(ctx): Promise<AgentSourceData> {
    const seen = new Seen()
    const sessions: AgentSession[] = []
    for (const user of cursorUserDirs(ctx)) {
      const db = await openDb(join(user, 'globalStorage', 'state.vscdb'), sqliteBackend(ctx))
      if (!db) continue
      try {
        sessions.push(...(await readStore(ctx, db, user, seen)))
      } catch {
        ctx.warn('other', 'Cursor sessions could not be read')
      } finally {
        db.close()
      }
    }
    return { sessions, history: [] }
  },
}
