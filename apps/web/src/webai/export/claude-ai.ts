// Claude.ai data export (Settings, Privacy, Export data). conversations.json is an array of
// conversations: { uuid, name, created_at, chat_messages: [{ uuid, sender, text, content,
// created_at, ... }] }. `content` holds typed blocks: text, thinking, tool_use, tool_result.
// When the messages carry parent links (parent_message_uuid), only the branch ending at the
// conversation's current leaf (current_leaf_message_uuid, else the last message) is read, so an
// edited or retried turn counts once; otherwise the messages are read in order.
//
// Read: sender, created_at, the text of the person's own messages (in memory, for counting
// only), and the names of tool_use blocks. The export names no model, so replies count in no
// model family.

import type { AgentEvent, AgentSession } from '@unwrapped/codec'

import { EXPORT_AGENTS } from './sources'
import { browserOffset, isoEpoch } from './time'

type Rec = Record<string, unknown>

const rec = (v: unknown): Rec | undefined =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Rec) : undefined
const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined)
/** The objects in a list; anything else is skipped. */
function recs(v: unknown): Rec[] {
  const out: Rec[] = []
  if (Array.isArray(v)) for (const x of v as unknown[]) if (rec(x)) out.push(x as Rec)
  return out
}
const blocks = (m: Rec): Rec[] => recs(m.content)

/** A Claude.ai conversation has a chat_messages list. */
export function isClaudeAiConversation(v: unknown): boolean {
  return Array.isArray(rec(v)?.chat_messages)
}

/** The messages to count, in conversation order. */
export function claudeBranch(conversation: Rec): Rec[] {
  const messages = recs(conversation.chat_messages)
  const byId = new Map<string, Rec>()
  for (const m of messages) {
    const id = str(m.uuid)
    if (id !== undefined) byId.set(id, m)
  }
  // Walk the tree only when the parent links form one: a single message without a parent here.
  const roots = messages.filter((m) => !byId.has(str(m.parent_message_uuid) ?? '')).length
  if (roots !== 1) return messages
  const leaf: Rec | undefined =
    byId.get(str(conversation.current_leaf_message_uuid) ?? '') ?? messages[messages.length - 1]
  const out: Rec[] = []
  const seen = new Set<Rec>()
  for (
    let m: Rec | undefined = leaf;
    m && !seen.has(m);
    m = byId.get(str(m.parent_message_uuid) ?? '')
  ) {
    seen.add(m)
    out.push(m)
  }
  return out.reverse()
}

/** What the person typed: the text blocks, else the flat `text`. Attachments are not typed. */
function humanText(m: Rec): string {
  const typed = blocks(m)
    .filter((b) => b.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text as string)
  return typed.length > 0 ? typed.join('\n') : (str(m.text) ?? '')
}

/** One conversation as a session: the person's messages, each answer, and tool calls by name. */
export function claudeAiSession(conversation: Rec, fallbackId: string): AgentSession {
  const events: AgentEvent[] = []
  let last = isoEpoch(conversation.created_at)
  for (const m of claudeBranch(conversation)) {
    const at = isoEpoch(m.created_at) ?? last
    if (at === undefined) continue
    last = at
    const offset = browserOffset(at)
    if (m.sender === 'human') {
      const text = humanText(m)
      if (text.trim() !== '') events.push({ kind: 'human', at, offset, text })
    } else if (m.sender === 'assistant') {
      events.push({ kind: 'reply', at, offset })
      for (const b of blocks(m)) {
        const name = b.type === 'tool_use' ? str(b.name) : undefined
        if (name) events.push({ kind: 'tool', at, offset, name })
      }
    }
  }
  const id = str(conversation.uuid) ?? fallbackId
  return { agent: EXPORT_AGENTS['claude-ai'].agent, id, human: true, plan: false, events }
}
