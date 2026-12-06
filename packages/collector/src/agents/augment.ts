// Augment Auggie CLI adapter (closed source; format from one third-party parser, confidence L).
//
// Reads ~/.augment/sessions/<sessionId>.json, one full snapshot per session: {sessionId,
// created, modified, agentState:{modelId}, chatHistory:[{completed, finishedAt, exchange:
// {request_message?, model_id, request_nodes?, response_nodes:[{type, tool_use?:{tool_name,
// tool_use_id}}]}}]}. Only finishedAt is stored per turn, so every event of a turn uses it.
//
// Human prompts: an exchange with a non-empty request_message and no tool-result request node
// (agent follow-up exchanges carry tool results, not typed text). Replies: one per exchange with
// response nodes, model from exchange.model_id or agentState.modelId. Interrupt: completed ===
// false. Tools: response nodes carrying tool_use.tool_name, deduplicated by tool_use_id; the
// node-type ints are unverified, so a node without an id counts only when its type is 5
// (TOOL_USE in Augment's client enums), and nothing else depends on the ints.
//
// Never read: tool inputs (input_json), tool results, response text, workspace chunks, IDE
// state, images. The JSON reviver drops those keys; a tool-result node is reduced to `true`.

import { join } from 'node:path'

import { AGENT } from '../dicts'
import type { AgentAdapter, AgentSession, AgentSourceData } from './types'
import { arr, list, readJson, rec, Seen, str, when } from './util'

const DROP_KEYS = new Set([
  'input_json',
  'content',
  'text_node',
  'response_text',
  'workspace_file_chunks',
  'ide_state_node',
  'image_node',
  'image_id_node',
  'rich_text_json_repr',
  'thinking',
  'agentMemories',
  'rules',
  'mentioned_items',
  'blobs',
  'user_guidelines',
  'workspace_guidelines',
])

const reviver = (key: string, value: unknown): unknown => {
  if (key === 'tool_result_node') return true
  return DROP_KEYS.has(key) ? undefined : value
}

const TOOL_USE_NODE = 5

function hasToolResult(nodes: unknown): boolean {
  return arr(nodes).some((n) => rec(n)?.tool_result_node === true)
}

export function augmentSession(
  snap: Record<string, unknown>,
  fallbackId: string,
  ids: Seen,
  tools: Seen,
  cwds: Set<string>,
): AgentSession | undefined {
  const id = str(snap.sessionId) ?? fallbackId
  if (!ids.first(id)) return undefined
  const agentState = rec(snap.agentState)
  for (const v of [snap.cwd, snap.workspaceRoot, agentState?.cwd, agentState?.workspaceRoot]) {
    if (typeof v === 'string' && v !== '') cwds.add(v)
  }
  const fallbackModel = str(agentState?.modelId) ?? ''
  const session: AgentSession = { agent: AGENT.augment, id, human: true, plan: false, events: [] }
  let last = when(snap.created)
  for (const item of arr(snap.chatHistory)) {
    const turn = rec(item)
    const ex = rec(turn?.exchange)
    if (!turn || !ex) continue
    const t = when(turn.finishedAt) ?? last
    if (!t) continue
    last = t
    const [at, offset] = t
    const text = str(ex.request_message)
    if (text !== undefined && text.trim() !== '' && !hasToolResult(ex.request_nodes)) {
      session.events.push({ kind: 'human', at, offset, text })
    }
    const nodes = arr(ex.response_nodes).map(rec)
    if (nodes.length) {
      const model = str(ex.model_id) || fallbackModel
      session.events.push({ kind: 'reply', at, offset, model })
    }
    for (const n of nodes) {
      const use = rec(n?.tool_use)
      const name = str(use?.tool_name)
      if (!name) continue
      const tid = str(use?.tool_use_id)
      if (tid ? !tools.first(`${id}/${tid}`) : n?.type !== TOOL_USE_NODE) continue
      session.events.push({ kind: 'tool', at, offset, name })
    }
    if (turn.completed === false) session.events.push({ kind: 'interrupt', at, offset })
  }
  return session
}

export const augment: AgentAdapter = {
  agent: AGENT.augment,
  async read(ctx): Promise<AgentSourceData> {
    const sessions: AgentSession[] = []
    const ids = new Seen()
    const tools = new Seen()
    for (const f of await list(join(ctx.home, '.augment', 'sessions'))) {
      if (!f.file || !f.name.endsWith('.json')) continue
      try {
        const snap = rec(await readJson(f.path, reviver))
        const s = snap && augmentSession(snap, f.name.slice(0, -5), ids, tools, ctx.agentCwds)
        if (s) sessions.push(s)
      } catch {
        ctx.warn('other', 'Augment sessions could not be read')
      }
    }
    return { sessions, history: [] }
  },
}
