// Qwen Code adapter (QwenLM/qwen-code).
//
// Reads <runtime>/projects/<sanitized cwd>/chats/<sessionId>.jsonl, where runtime is
// $QWEN_RUNTIME_DIR, $QWEN_HOME or ~/.qwen (all are checked). Background subagent transcripts in
// <project>/subagents/<parentSessionId>/agent-<id>.jsonl are non-human sessions. Files from the
// Gemini-fork era (tmp/<hash>/chats/session-*.json[l]) are read with the Gemini CLI reader.
//
// Each line is a ChatRecord {uuid, sessionId, timestamp, type, subtype?, cwd, message?, model?,
// provenance?, systemPayload?, isSidechain?, agentId?}. `/branch` copies records verbatim with
// the same uuid into a new session file, so records are deduplicated on uuid.
//
// Human prompts: type 'user' with no subtype (or the 'mid_turn_user_message' steering subtype),
// provenance absent or 'real_user', not a sidechain/agent record, and no functionResponse part.
// systemPayload.displayText is the text as typed. Slash commands are separate system records,
// never user records. Replies: type 'assistant', model from `model`. Tools: functionCall parts of
// assistant messages, name only. Interrupt: system turn_result with state 'cancelled' and
// cancelReason 'user'. Plan: approvalMode 'plan' (session_approval_mode records or a user
// record's executionContext) or the enter/exit_plan_mode tools.
//
// Never read: tool args and results (toolCallResult, functionResponse.response), compression
// payloads, hook context, attachments, file-history snapshots, titles. The reviver drops them.

import { join } from 'node:path'

import { AGENT } from '../dicts'
import { lines, parseLine } from '../jsonl'
import type { CollectContext } from '../modules/types'
import { readGeminiChat, type GeminiShared } from './gemini'
import type { AgentAdapter, AgentEvent, AgentSession, AgentSourceData } from './types'
import { arr, list, rec, type Rec, Seen, str, when } from './util'

const DROP_KEYS = new Set([
  'args',
  'response',
  'result',
  'toolCallResult',
  'hookContext',
  'inputAnnotations',
  'attachmentReferences',
  'resourceLinks',
  'inlineData',
  'fileData',
  'executableCode',
  'codeExecutionResult',
  'compressedHistory',
  'history',
  'snapshot',
  'title',
  'description',
  'rawCommand',
  'outputText',
])

const reviver = (key: string, value: unknown): unknown => (DROP_KEYS.has(key) ? undefined : value)

/** Records that are never needed, skipped before parsing (they can carry large payloads). */
const SKIP =
  /"subtype":"(chat_compression|memory_catalog_snapshot|permission_context_snapshot|ui_telemetry|attribution_snapshot|file_history_snapshot|session_artifact_snapshot|session_sources_snapshot|generated_ui_state|custom_title|omni_recall)"/

const HUMAN_SUBTYPES = new Set([undefined, 'mid_turn_user_message'])
const HUMAN_PROVENANCE = new Set([undefined, 'real_user'])

function promptText(r: Rec): string | undefined {
  const display = str(rec(r.systemPayload)?.displayText)
  const parts = arr(rec(r.message)?.parts)
  if (parts.some((p) => rec(p)?.functionResponse !== undefined)) return undefined
  if (display !== undefined) return display
  const out: string[] = []
  for (const p of parts) {
    const t = rec(p)
    if (t && t.thought !== true && typeof t.text === 'string') out.push(t.text)
  }
  return out.join('')
}

interface Shared {
  uuids: Seen
  cwds: Set<string>
}

async function readSession(
  path: string,
  fallbackId: string,
  subagent: boolean,
  seen: Shared,
): Promise<AgentSession> {
  const session: AgentSession = {
    agent: AGENT.qwenCode,
    id: fallbackId,
    human: !subagent,
    plan: false,
    events: [],
  }
  let first = true
  const ev = (e: AgentEvent) => session.events.push(e)
  for await (const line of lines(path)) {
    if (SKIP.test(line)) continue
    const r = parseLine(line, reviver)
    if (!r) continue
    if (first && !subagent && typeof r.sessionId === 'string') session.id = r.sessionId
    first = false
    const cwd = str(r.cwd)
    if (cwd) seen.cwds.add(cwd)
    if (!seen.uuids.first(str(r.uuid))) continue
    const w = when(r.timestamp)
    if (!w) continue
    const [at, offset] = w
    const sidechain = r.isSidechain === true || r.agentId !== undefined
    const payload = rec(r.systemPayload)
    if (rec(r.executionContext)?.approvalMode === 'plan') session.plan = true

    if (r.type === 'user') {
      if (!session.human || sidechain) continue
      if (!HUMAN_SUBTYPES.has(str(r.subtype)) || !HUMAN_PROVENANCE.has(str(r.provenance))) continue
      const text = promptText(r)
      if (text !== undefined && text.trim() !== '') ev({ kind: 'human', at, offset, text })
    } else if (r.type === 'assistant') {
      // A subagent's records forwarded into the parent count their tools, not their replies.
      if (!sidechain || !session.human) ev({ kind: 'reply', at, offset, model: str(r.model) ?? '' })
      for (const p of arr(rec(r.message)?.parts)) {
        const call = rec(rec(p)?.functionCall)
        const name = call && str(call.name)
        if (!name) continue
        ev({ kind: 'tool', at, offset, name })
        if (name === 'enter_plan_mode' || name === 'exit_plan_mode') session.plan = true
      }
    } else if (r.type === 'system') {
      if (r.subtype === 'turn_result') {
        if (payload?.state === 'cancelled' && payload.cancelReason === 'user')
          ev({ kind: 'interrupt', at, offset })
      } else if (r.subtype === 'session_approval_mode') {
        if (payload?.approvalMode === 'plan' || payload?.mode === 'plan') session.plan = true
      }
    }
  }
  return session
}

export function qwenRoots(ctx: CollectContext): string[] {
  const e = ctx.env
  return [
    ...new Set(
      [e.QWEN_RUNTIME_DIR, e.QWEN_HOME, join(ctx.home, '.qwen')].filter((x): x is string => !!x),
    ),
  ]
}

export const qwenCode: AgentAdapter = {
  agent: AGENT.qwenCode,
  async read(ctx): Promise<AgentSourceData> {
    const seen: Shared = { uuids: new Seen(), cwds: ctx.agentCwds }
    const sessions: AgentSession[] = []
    const legacy: GeminiShared = {
      agent: AGENT.qwenCode,
      sessions: new Map(),
      messages: new Seen(),
      tools: new Seen(),
    }
    for (const root of qwenRoots(ctx)) {
      for (const project of await list(join(root, 'projects'))) {
        if (!project.dir) continue
        try {
          for (const f of await list(join(project.path, 'chats'))) {
            if (!f.file || !f.name.endsWith('.jsonl')) continue
            sessions.push(await readSession(f.path, f.name.slice(0, -6), false, seen))
          }
          for (const parent of await list(join(project.path, 'subagents'))) {
            if (!parent.dir) continue
            for (const f of await list(parent.path)) {
              if (!f.file || !/^agent-.*\.jsonl$/.test(f.name)) continue
              sessions.push(
                await readSession(f.path, `${parent.name}/${f.name.slice(0, -6)}`, true, seen),
              )
            }
          }
        } catch {
          ctx.warn('other', 'Qwen Code sessions could not be read')
        }
      }
      // Gemini-fork era (2025): tmp/<sha256(cwd)>/chats/session-*.json[l].
      for (const project of await list(join(root, 'tmp'))) {
        if (!project.dir) continue
        try {
          const files = (await list(join(project.path, 'chats')))
            .filter((f) => f.file && /^session-.*\.jsonl?$/.test(f.name))
            .sort((a, b) => Number(b.name.endsWith('.jsonl')) - Number(a.name.endsWith('.jsonl')))
          for (const f of files)
            await readGeminiChat(f.path, f.name.replace(/\.jsonl?$/, ''), false, legacy)
        } catch {
          ctx.warn('other', 'Qwen Code sessions could not be read')
        }
      }
    }
    return { sessions: [...sessions, ...legacy.sessions.values()], history: [] }
  },
}
