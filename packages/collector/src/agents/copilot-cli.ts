// GitHub Copilot CLI adapter (`copilot`, github/copilot-cli).
//
// Reads <copilotHome>/session-state/<sessionId>/events.jsonl and the older flat
// session-state/<sessionId>.jsonl (the directory wins when both exist), where copilotHome is
// $COPILOT_HOME or ~/.copilot (very old builds used $XDG_CONFIG_HOME/.copilot, also checked).
// The CLI is closed source; the event schema is the generated one in github/copilot-sdk
// (session-events.ts). Legacy history-session-state/*.json files are not read.
//
// Every line is an event {id, parentId, timestamp, type, data, agentId?, checkpoint?}. Events
// with `checkpoint: true` are replay copies and skipped; events are deduplicated on `id` so a
// /fork copy counts once. Events carrying `agentId` come from a sub-agent forwarded into the
// parent log: they go to a separate non-human session (their tool calls still count).
//
// Human prompts: user.message without agentId, `source`, `agentAuthored` or
// `isAutopilotContinuation`; text from data.content (the text as displayed). Slash commands are
// command.* events, but a bare `/command` user message is dropped too. Replies:
// assistant.message, model from data.model, else the last session.model_change / selectedModel.
// Tools: tool.execution_start data.toolName (deduplicated on toolCallId). Interrupt: abort with
// reason user_initiated or user_abort. Plan: session.mode_changed to 'plan', a user message with
// agentMode 'plan', or exit_plan_mode.* events. A session detached from a spawning parent is
// non-human. cwd: session.start data.context.cwd. Sessions whose start/meta events carry
// client_name "vscode-agent-host" are VS Code agent sessions run on the CLI engine; they are not
// in VS Code's chatSessions, so they are counted here (as Copilot, like the VS Code reader).
//
// Never read: tool arguments and results, transformedContent, attachments, assistant content,
// reasoning, workspace.yaml (names), session.db, session-store.db. The reviver drops those keys.

import { join } from 'node:path'

import { AGENT } from '../dicts'
import { lines, parseLine } from '../jsonl'
import type { CollectContext } from '../modules/types'
import type { AgentAdapter, AgentEvent, AgentSession, AgentSourceData } from './types'
import { list, rec, Seen, str, when } from './util'

const DROP_KEYS = new Set([
  'arguments',
  'result',
  'output',
  'partialOutput',
  'detailedContent',
  'transformedContent',
  'attachments',
  'toolRequests',
  'reasoningText',
  'reasoningOpaque',
  'encryptedContent',
  'hostInstructionsBefore',
  'hostInstructionsAfter',
  'toolTelemetry',
  'summaryContent',
  'checkpointContent',
])

const reviver = (key: string, value: unknown): unknown => (DROP_KEYS.has(key) ? undefined : value)

/** Event types never needed, skipped before parsing (streaming deltas, tool output, hooks). */
const SKIP =
  /"type":"(assistant\.(message_delta|reasoning_delta|reasoning|streaming_delta|tool_call_delta|usage)|tool\.execution_(complete|partial_result|progress)|hook\.[a-z_]+|session\.compaction_complete)"/

/** Sessions VS Code runs through the CLI engine (client_name in session start/meta events). */

/** A bare slash command (`/model`, `/clear foo`), not a path like /Users/x. */
const SLASH = /^\/[a-z][\w:-]*(\s|$)/i

interface Shared {
  sessions: Seen
  events: Seen
  calls: Seen
  cwds: Set<string>
}

async function readEvents(path: string, fallbackId: string, seen: Shared): Promise<AgentSession[]> {
  const main: AgentSession = {
    agent: AGENT.copilot,
    id: fallbackId,
    human: true,
    plan: false,
    events: [],
  }
  const subs = new Map<string, AgentSession>()
  const target = (agentId: string | undefined): AgentSession => {
    if (!agentId) return main
    let s = subs.get(agentId)
    if (!s) {
      s = { agent: AGENT.copilot, id: '', human: false, plan: false, events: [] }
      subs.set(agentId, s)
    }
    return s
  }
  let model = ''
  for await (const line of lines(path)) {
    if (SKIP.test(line)) continue
    const r = parseLine(line, reviver)
    if (!r || r.checkpoint === true || r.ephemeral === true) continue
    const d = rec(r.data) ?? {}
    const type = str(r.type)
    const fresh = seen.events.first(str(r.id))
    if (type === 'session.start') {
      const sid = str(d.sessionId)
      if (sid && fresh && main.id === fallbackId && seen.sessions.first(sid)) main.id = sid
      const cwd = str(rec(d.context)?.cwd)
      if (cwd) seen.cwds.add(cwd)
      model = str(d.selectedModel) ?? model
      if (str(d.detachedFromSpawningParentSessionId)) main.human = false
    }
    if (!fresh) continue
    const w = when(r.timestamp)
    if (!w) continue
    const [at, offset] = w
    const agentId = str(r.agentId)
    const s = target(agentId)
    const ev = (e: AgentEvent) => s.events.push(e)
    switch (type) {
      case 'session.model_change':
        model = str(d.newModel) ?? model
        break
      case 'session.mode_changed':
        if (d.newMode === 'plan') s.plan = true
        break
      case 'exit_plan_mode.requested':
      case 'exit_plan_mode.completed':
        s.plan = true
        break
      case 'user.message': {
        if (d.agentMode === 'plan') s.plan = true
        if (agentId || !s.human) break
        if (d.source != null || d.agentAuthored === true || d.isAutopilotContinuation === true)
          break
        const text = str(d.content)
        if (text === undefined || text.trim() === '' || SLASH.test(text.trim())) break
        ev({ kind: 'human', at, offset, text })
        break
      }
      case 'assistant.message':
        ev({ kind: 'reply', at, offset, model: str(d.model) ?? model })
        break
      case 'tool.execution_start': {
        const name = str(d.toolName)
        if (!name || !seen.calls.first(str(d.toolCallId))) break
        ev({ kind: 'tool', at, offset, name })
        break
      }
      case 'abort':
        if (d.reason === 'user_initiated' || d.reason === 'user_abort')
          ev({ kind: 'interrupt', at, offset })
        break
    }
  }
  for (const [agentId, s] of subs) s.id = `${main.id}/${agentId}`
  return [main, ...subs.values()]
}

export function copilotRoots(ctx: CollectContext): string[] {
  const e = ctx.env
  if (e.COPILOT_HOME) return [e.COPILOT_HOME]
  return [
    ...new Set(
      [
        join(ctx.home, '.copilot'),
        e.XDG_CONFIG_HOME && join(e.XDG_CONFIG_HOME, '.copilot'),
        join(ctx.home, '.config', '.copilot'),
      ].filter((x): x is string => !!x),
    ),
  ]
}

export const copilotCli: AgentAdapter = {
  agent: AGENT.copilot,
  async read(ctx): Promise<AgentSourceData> {
    const seen: Shared = {
      sessions: new Seen(),
      events: new Seen(),
      calls: new Seen(),
      cwds: ctx.agentCwds,
    }
    const sessions: AgentSession[] = []
    for (const root of copilotRoots(ctx)) {
      try {
        const entries = await list(join(root, 'session-state'))
        const dirs = new Set(entries.filter((e) => e.dir).map((e) => e.name))
        for (const e of entries) {
          let path: string | undefined
          let id = e.name
          if (e.dir) path = join(e.path, 'events.jsonl')
          else if (e.file && e.name.endsWith('.jsonl')) {
            id = e.name.slice(0, -6)
            if (dirs.has(id)) continue
            path = e.path
          }
          if (!path) continue
          sessions.push(...(await readEvents(path, id, seen)))
        }
      } catch {
        ctx.warn('other', 'Copilot CLI sessions could not be read')
      }
    }
    return { sessions, history: [] }
  },
}
