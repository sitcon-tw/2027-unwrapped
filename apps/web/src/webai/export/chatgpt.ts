// ChatGPT data export (Settings, Data controls, Export data). conversations.json, split over
// several conversations*.json files in newer exports, is an array of conversations. Each keeps
// its messages as a tree, `mapping` (node id -> { message, parent, children }), because editing a
// prompt or regenerating an answer adds a branch; `current_node` is the leaf of the branch the
// person last saw. Only that branch is read, root first, so an edited or regenerated turn counts
// once.
//
// Read: author.role and, for tool messages, author.name; create_time; content.content_type; the
// string parts of the person's own messages (in memory, for counting only); recipient;
// metadata.model_slug and the flags that hide a message from the conversation.

import type { AgentEvent, AgentSession } from '@unwrapped/codec'

import { EXPORT_AGENTS } from './sources'
import { browserOffset, numberEpoch } from './time'

type Rec = Record<string, unknown>

const rec = (v: unknown): Rec | undefined =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Rec) : undefined
const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined)

/** A ChatGPT conversation has a message tree. */
export function isChatGptConversation(v: unknown): boolean {
  return rec(rec(v)?.mapping) !== undefined
}

/** Without a usable current_node: from the root, follow the newest (last) child to a leaf. */
function newestLeaf(mapping: Rec): string | undefined {
  let id: string | undefined
  for (const [key, node] of Object.entries(mapping)) {
    const parent = str(rec(node)?.parent)
    if (parent === undefined || !rec(mapping[parent])) {
      id = key
      break
    }
  }
  const seen = new Set<string>()
  while (id !== undefined && !seen.has(id)) {
    seen.add(id)
    const children = rec(mapping[id])?.children
    const next = Array.isArray(children) ? str(children[children.length - 1]) : undefined
    if (next === undefined || !rec(mapping[next])) return id
    id = next
  }
  return id
}

/** Messages on the branch the person last saw, root first. */
export function currentBranch(conversation: Rec): Rec[] {
  const mapping = rec(conversation.mapping) ?? {}
  let id = str(conversation.current_node)
  if (id === undefined || !rec(mapping[id])) id = newestLeaf(mapping)
  const out: Rec[] = []
  const seen = new Set<string>()
  while (id !== undefined && !seen.has(id)) {
    seen.add(id)
    const node = rec(mapping[id])
    if (!node) break
    const message = rec(node.message)
    if (message) out.push(message)
    id = str(node.parent)
  }
  return out.reverse()
}

/**
 * Not part of the conversation as shown: the system prompt, custom instructions, memory and other
 * context the client adds.
 */
function hidden(m: Rec): boolean {
  const meta = rec(m.metadata)
  if (
    meta &&
    (meta.is_visually_hidden_from_conversation === true ||
      meta.is_user_system_message === true ||
      meta.is_contextual_answers_system_message === true ||
      meta.user_context_message_data != null)
  )
    return true
  const type = rec(m.content)?.content_type
  return type === 'user_editable_context' || type === 'model_editable_context'
}

const TEXT_TYPES = new Set(['text', 'multimodal_text'])

function parts(m: Rec): unknown[] {
  const p = rec(m.content)?.parts
  return Array.isArray(p) ? p : []
}

/**
 * One conversation as a session: the person's messages (string parts only; an image or a voice
 * clip alone is not a typed message), the answers shown to them, and tool results by tool name.
 */
export function chatgptSession(conversation: Rec, fallbackId: string): AgentSession {
  const events: AgentEvent[] = []
  const defaultModel = str(conversation.default_model_slug)
  let last = numberEpoch(conversation.create_time)
  for (const m of currentBranch(conversation)) {
    const at = numberEpoch(m.create_time) ?? last
    if (at === undefined) continue
    last = at
    if (hidden(m)) continue
    const offset = browserOffset(at)
    const author = rec(m.author)
    const role = author?.role
    const type = str(rec(m.content)?.content_type) ?? ''
    if (role === 'user') {
      if (!TEXT_TYPES.has(type)) continue
      const text = parts(m)
        .filter((p): p is string => typeof p === 'string')
        .join('\n')
      if (text.trim() !== '') events.push({ kind: 'human', at, offset, text })
    } else if (role === 'assistant') {
      // A message addressed to a tool is the call; the tool's own message counts it below.
      if ((str(m.recipient) ?? 'all') !== 'all' || !TEXT_TYPES.has(type)) continue
      const shown = parts(m).some((p) =>
        typeof p === 'string' ? p.trim() !== '' : rec(p) !== undefined,
      )
      if (!shown) continue
      const model = str(rec(m.metadata)?.model_slug) ?? defaultModel
      events.push(
        model === undefined ? { kind: 'reply', at, offset } : { kind: 'reply', at, offset, model },
      )
    } else if (role === 'tool') {
      const name = str(author?.name)
      if (name) events.push({ kind: 'tool', at, offset, name })
    }
  }
  const id = str(conversation.conversation_id) ?? str(conversation.id) ?? fallbackId
  return { agent: EXPORT_AGENTS.chatgpt.agent, id, human: true, plan: false, events }
}
