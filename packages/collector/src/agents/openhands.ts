// OpenHands CLI adapter (OpenHands-CLI on software-agent-sdk V1).
//
// Reads $OPENHANDS_CONVERSATIONS_DIR (default $OPENHANDS_PERSISTENCE_DIR/conversations, default
// ~/.openhands/conversations): one dir per conversation with base_state.json and
// events/event-<idx>-<uuid>.json, one JSON file per event {kind, id, timestamp, source, …}.
// Timestamps are Python isoformat() strings, usually without an offset (local time).
//
// Human prompts: MessageEvent with source 'user', text from llm_message.content[].text.
// Replies: one per LLM response (MessageEvent from the agent, or ActionEvents sharing one
// llm_response_id). Tools: ActionEvent tool_name. Interrupts: PauseEvent / InterruptEvent from
// the user. The model is per conversation (base_state.json agent.llm.model); the cwd comes from
// base_state.json workspace.
//
// Never read: action arguments, observations (tool output), thoughts and reasoning, system
// prompts, extended content, and anything credential-like in base_state.json (API keys, secrets).
// The JSON revivers drop those keys before anything sees them. The older V0 CLI layout
// (~/.openhands/sessions) has another schema and is not read.

import { join } from 'node:path'

import { AGENT } from '../dicts'
import type { AgentAdapter, AgentSession, AgentSourceData } from './types'
import { arr, list, readJson, rec, Seen, str, when } from './util'

const EVENT_DROP = new Set([
  'action',
  'observation',
  'tool_call',
  'tool_calls',
  'thought',
  'reasoning_content',
  'thinking_blocks',
  'responses_reasoning_item',
  'extended_content',
  'activated_skills',
  'activated_microagents',
  'system_prompt',
  'tools',
  'dynamic_context',
  'forgotten_event_ids',
  'summary',
  'error',
  'reason',
  'metrics',
])

const eventReviver = (key: string, value: unknown): unknown =>
  EVENT_DROP.has(key) ? undefined : value

/** base_state.json: keep the model and workspace paths, never secrets or prompts. */
const STATE_DROP =
  /key|secret|token|password|credential|auth|header|prompt|condenser|stats|tools|mcp|context|agent_context|metadata/i

const stateReviver = (key: string, value: unknown): unknown =>
  key !== '' && STATE_DROP.test(key) ? undefined : value

const WORKSPACE_KEYS = ['working_dir', 'cwd', 'path', 'mount_path', 'root', 'repo_path']

function conversationsDir(env: Readonly<Record<string, string | undefined>>, home: string) {
  if (env.OPENHANDS_CONVERSATIONS_DIR) return env.OPENHANDS_CONVERSATIONS_DIR
  return join(env.OPENHANDS_PERSISTENCE_DIR ?? join(home, '.openhands'), 'conversations')
}

function messageText(llm: unknown): string | undefined {
  const m = rec(llm)
  if (!m) return undefined
  if (typeof m.content === 'string') return m.content
  const parts: string[] = []
  for (const b of arr(m.content)) {
    const r = rec(b)
    if (r?.type === 'text' && typeof r.text === 'string') parts.push(r.text)
  }
  return parts.length ? parts.join('\n') : undefined
}

async function readConversation(
  dir: string,
  id: string,
  seen: { events: Seen; responses: Seen },
  cwds: Set<string>,
): Promise<AgentSession> {
  const session: AgentSession = { agent: AGENT.openhands, id, human: true, plan: false, events: [] }
  const state = rec(await readJson(join(dir, 'base_state.json'), stateReviver))
  const model = str(rec(rec(state?.agent)?.llm)?.model) ?? ''
  const ws = rec(state?.workspace)
  for (const k of WORKSPACE_KEYS) {
    const v = str(ws?.[k])
    if (v) {
      cwds.add(v)
      break
    }
  }
  for (const f of await list(join(dir, 'events'))) {
    if (!f.file || !f.name.endsWith('.json')) continue
    const ev = rec(await readJson(f.path, eventReviver))
    if (!ev || !seen.events.first(str(ev.id))) continue
    const t = when(ev.timestamp)
    if (!t) continue
    const [at, offset] = t
    const kind = ev.kind
    if (kind === 'MessageEvent') {
      if (ev.source === 'user') {
        const text = messageText(ev.llm_message)
        if (text !== undefined && text.trim() !== '')
          session.events.push({ kind: 'human', at, offset, text })
      } else if (ev.source === 'agent') {
        if (seen.responses.first(str(ev.llm_response_id)))
          session.events.push({ kind: 'reply', at, offset, model })
      }
    } else if (kind === 'ActionEvent') {
      const rid = str(ev.llm_response_id)
      if (!rid || seen.responses.first(rid))
        session.events.push({ kind: 'reply', at, offset, model })
      const name = str(ev.tool_name)
      if (name) session.events.push({ kind: 'tool', at, offset, name })
    } else if ((kind === 'PauseEvent' || kind === 'InterruptEvent') && ev.source === 'user') {
      session.events.push({ kind: 'interrupt', at, offset })
    }
  }
  return session
}

export const openhands: AgentAdapter = {
  agent: AGENT.openhands,
  async read(ctx): Promise<AgentSourceData> {
    const sessions: AgentSession[] = []
    const ids = new Seen()
    const seen = { events: new Seen(), responses: new Seen() }
    for (const d of await list(conversationsDir(ctx.env, ctx.home))) {
      if (!d.dir || !ids.first(d.name)) continue
      try {
        sessions.push(await readConversation(d.path, d.name, seen, ctx.agentCwds))
      } catch {
        ctx.warn('other', 'OpenHands conversations could not be read')
      }
    }
    return { sessions, history: [] }
  },
}
