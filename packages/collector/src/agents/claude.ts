// Claude Code adapter (PLAN-impl 2.2).
//
// Reads ~/.claude/projects/*/*.jsonl (sessions) and */<session>/subagents/*.jsonl (subagent
// threads), plus the timestamp and typed prompt (`display`, slash commands dropped) of each
// ~/.claude/history.jsonl line. The prompt text can leave only as the masked first message of
// the year. Records are deduplicated by `uuid`, replies by `message.id`, tool calls by the
// tool_use `id`.
//
// Never read: toolUseResult, lastPrompt, aiTitle, api-request*, attachment.attachment, pr-link,
// file-history-*. Lines of those record types are skipped before parsing, and the forbidden keys
// are dropped by the JSON reviver so no code path can reach them.

import { readdir } from 'node:fs/promises'
import { join } from 'node:path'

import { AGENT } from '../dicts'
import { lines, parseLine } from '../jsonl'
import type { CollectContext } from '../modules/types'
import { machineOffset, toEpoch } from '../time'
import type { AgentAdapter, AgentEvent, AgentSession, AgentSourceData } from './types'

/** Record types skipped without parsing. */
const SKIP_TYPES =
  /^\{"type":"(api-request[\w-]*|last-prompt|ai-title|attachment|pr-link|file-history-[\w-]+|data-flow-records|queue-operation)"/

/** Keys dropped while parsing, wherever they appear. */
export const FORBIDDEN_KEYS = new Set([
  'toolUseResult',
  'lastPrompt',
  'aiTitle',
  'attachment',
  'snapshot',
  'backup',
])

const reviver = (key: string, value: unknown): unknown =>
  FORBIDDEN_KEYS.has(key) ? undefined : value

/** Text injected by the client rather than typed (slash-command wrappers, hook output, reminders). */
const SYSTEM_TAG =
  /^\s*<(command-[\w-]+|local-command-[\w-]+|system-reminder|task-notification|user-prompt-submit-hook|bash-[\w-]+|ide_[\w-]+)[\s>]/
const INTERRUPT_TEXT = /^\[Request interrupted by user/

type Rec = Record<string, unknown>

function str(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined
}

function messageText(content: unknown): string | undefined {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return undefined
  const parts: string[] = []
  for (const b of content) {
    if (
      b &&
      typeof b === 'object' &&
      (b as Rec).type === 'text' &&
      typeof (b as Rec).text === 'string'
    ) {
      parts.push((b as Rec).text as string)
    } else return undefined // tool_result, images or anything else: not a typed prompt
  }
  return parts.length ? parts.join('\n') : undefined
}

/**
 * The text of a human-typed prompt, or undefined.
 * New schema: promptSource in {typed, queued}, origin.kind == human, or turnOrigin == human.
 * Old schema (none of those fields): string content, no isMeta/isCompactSummary, no system tag.
 */
export function humanText(r: Rec): string | undefined {
  if (r.type !== 'user' || r.isSidechain === true) return undefined
  if (r.isMeta === true || r.isCompactSummary === true) return undefined
  const msg = r.message as Rec | undefined
  if (!msg || typeof msg !== 'object') return undefined
  const hasNew = r.promptSource != null || r.origin != null || r.turnOrigin != null
  let text: string | undefined
  if (hasNew) {
    const origin = r.origin as Rec | null | undefined
    const human =
      r.promptSource === 'typed' ||
      r.promptSource === 'queued' ||
      (origin != null && origin.kind === 'human') ||
      r.turnOrigin === 'human'
    if (!human) return undefined
    text = messageText(msg.content)
  } else {
    text = typeof msg.content === 'string' ? msg.content : undefined
  }
  if (text === undefined || text.trim() === '') return undefined
  if (SYSTEM_TAG.test(text) || INTERRUPT_TEXT.test(text)) return undefined
  return text
}

interface Shared {
  uuids: Set<string>
  replies: Set<string>
  tools: Set<string>
  cwds: Set<string>
}

async function readSession(
  path: string,
  id: string,
  human: boolean,
  seen: Shared,
): Promise<AgentSession> {
  const session: AgentSession = { agent: AGENT.claudeCode, id, human, plan: false, events: [] }
  for await (const line of lines(path)) {
    if (SKIP_TYPES.test(line)) continue
    const r = parseLine(line, reviver)
    if (!r) continue
    if (r.permissionMode === 'plan') session.plan = true
    if (r.type !== 'user' && r.type !== 'assistant') continue
    const uuid = str(r.uuid)
    if (uuid) {
      if (seen.uuids.has(uuid)) continue
      seen.uuids.add(uuid)
    }
    const cwd = str(r.cwd)
    if (cwd) seen.cwds.add(cwd)
    const at = toEpoch(r.timestamp)
    if (at === undefined) continue
    const offset = machineOffset(at)
    const ev = (e: AgentEvent) => session.events.push(e)

    if (r.type === 'user') {
      const msg = r.message as Rec | undefined
      if (
        r.interruptedMessageId != null ||
        (typeof msg?.content === 'string' && INTERRUPT_TEXT.test(msg.content))
      ) {
        ev({ kind: 'interrupt', at, offset })
        continue
      }
      if (Array.isArray(msg?.content)) {
        const t = msg.content.find(
          (b) => b && typeof b === 'object' && (b as Rec).type === 'text',
        ) as Rec | undefined
        if (typeof t?.text === 'string' && INTERRUPT_TEXT.test(t.text)) {
          ev({ kind: 'interrupt', at, offset })
          continue
        }
      }
      const text = humanText(r)
      if (text !== undefined) ev({ kind: 'human', at, offset, text })
      continue
    }

    const msg = r.message as Rec | undefined
    if (!msg) continue
    const model = str(msg.model) ?? ''
    const mid = str(msg.id) ?? uuid
    if (model !== '<synthetic>' && mid && !seen.replies.has(mid)) {
      seen.replies.add(mid)
      ev({ kind: 'reply', at, offset, model })
    }
    if (Array.isArray(msg.content)) {
      for (const b of msg.content) {
        if (!b || typeof b !== 'object' || (b as Rec).type !== 'tool_use') continue
        const name = str((b as Rec).name)
        const tid = str((b as Rec).id)
        if (!name || (tid && seen.tools.has(tid))) continue
        if (tid) seen.tools.add(tid)
        ev({ kind: 'tool', at, offset, name })
      }
    }
  }
  return session
}

async function list(dir: string): Promise<{ name: string; dir: boolean; file: boolean }[]> {
  try {
    const entries = await readdir(dir, { withFileTypes: true })
    return entries
      .map((e) => ({ name: e.name, dir: e.isDirectory(), file: e.isFile() }))
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  } catch {
    return []
  }
}

/** The prompt (`display`) of one history.jsonl line; slash commands and blanks are dropped. */
function historyText(line: string): string | undefined {
  try {
    const v = (JSON.parse(line) as { display?: unknown }).display
    if (typeof v !== 'string' || !v.trim() || v.trimStart().startsWith('/')) return undefined
    return v
  } catch {
    return undefined
  }
}

/** history.jsonl timestamps. */
const HISTORY_TS = /(?<!\\)"timestamp"\s*:\s*(\d{10,13})/

export function claudeRoot(ctx: CollectContext): string {
  return ctx.env.CLAUDE_CONFIG_DIR ?? join(ctx.home, '.claude')
}

export const claudeCode: AgentAdapter = {
  agent: AGENT.claudeCode,
  async read(ctx): Promise<AgentSourceData> {
    const root = claudeRoot(ctx)
    const seen: Shared = {
      uuids: new Set(),
      replies: new Set(),
      tools: new Set(),
      cwds: ctx.agentCwds,
    }
    const sessions: AgentSession[] = []
    try {
      for (const project of await list(join(root, 'projects'))) {
        if (!project.dir) continue
        const pdir = join(root, 'projects', project.name)
        const entries = await list(pdir)
        for (const f of entries) {
          if (!f.file || !f.name.endsWith('.jsonl')) continue
          sessions.push(await readSession(join(pdir, f.name), f.name.slice(0, -6), true, seen))
        }
        for (const d of entries) {
          if (!d.dir) continue
          const sub = join(pdir, d.name, 'subagents')
          for (const f of await list(sub)) {
            if (!f.file || !f.name.endsWith('.jsonl')) continue
            sessions.push(await readSession(join(sub, f.name), `${d.name}/${f.name}`, false, seen))
          }
        }
      }
    } catch {
      ctx.warn('claude-code', 'transcripts could not be read')
    }

    const history: [number, number, string?][] = []
    try {
      for await (const line of lines(join(root, 'history.jsonl'))) {
        const m = HISTORY_TS.exec(line)
        if (!m?.[1]) continue
        const at = toEpoch(Number(m[1]))
        if (at !== undefined) history.push([at, machineOffset(at), historyText(line)])
      }
    } catch {
      ctx.warn('claude-history', 'history could not be read')
    }
    return { sessions, history }
  },
}
