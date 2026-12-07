// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { isChatGptConversation } from './chatgpt'
import { claudeAiSession, claudeBranch, isClaudeAiConversation } from './claude-ai'
import { claudeConversation, iso } from './fixtures.test-helper'
import { browserOffset, isoEpoch } from './time'

const T = Date.UTC(2026, 4, 11, 13) / 1000

const conversation = claudeConversation({
  uuid: 'c-1',
  createdAt: iso(T),
  messages: [
    { sender: 'human', at: iso(T + 5), text: '為什麼這段 code 會 panic？' },
    {
      sender: 'assistant',
      at: iso(T + 30),
      text: 'Let me look it up.',
      content: [
        { type: 'thinking', thinking: 'private reasoning', summaries: [] },
        { type: 'text', text: 'Let me look it up.' },
        { type: 'tool_use', name: 'web_search', input: { query: 'rust panic' } },
        { type: 'tool_result', name: 'web_search', content: [], is_error: false },
        { type: 'tool_use', name: 'repl', input: { code: '1 + 1' } },
        { type: 'text', text: 'Found it.' },
      ],
    },
    // A message with only an attachment carries no typed text.
    { sender: 'human', at: iso(T + 60), text: '', content: [] },
    { sender: 'human', at: iso(T + 90), text: 'thanks!' },
    { sender: 'assistant', at: iso(T + 95), text: 'Anytime.' },
  ],
})

describe('Claude.ai conversation', () => {
  it('is told apart by content', () => {
    expect(isClaudeAiConversation(conversation)).toBe(true)
    expect(isChatGptConversation(conversation)).toBe(false)
  })

  it('reads microsecond ISO times', () => {
    expect(isoEpoch('2026-05-11T13:00:05.123456Z')).toBe(T + 5)
    expect(isoEpoch('2026-05-11T13:00:05+00:00')).toBe(T + 5)
    expect(isoEpoch('not a date')).toBeUndefined()
  })

  it('becomes one session; replies name no model', () => {
    const s = claudeAiSession(conversation, '#0')
    expect(s).toMatchObject({ agent: 32, id: 'c-1', human: true, plan: false })
    const o = (at: number) => browserOffset(at)
    expect(s.events).toEqual([
      { kind: 'human', at: T + 5, offset: o(T + 5), text: '為什麼這段 code 會 panic？' },
      { kind: 'reply', at: T + 30, offset: o(T + 30) },
      { kind: 'tool', at: T + 30, offset: o(T + 30), name: 'web_search' },
      { kind: 'tool', at: T + 30, offset: o(T + 30), name: 'repl' },
      { kind: 'human', at: T + 90, offset: o(T + 90), text: 'thanks!' },
      { kind: 'reply', at: T + 95, offset: o(T + 95) },
    ])
  })

  it('reads the flat text when there are no content blocks', () => {
    const old = claudeConversation({
      uuid: 'old',
      createdAt: iso(T),
      messages: [{ sender: 'human', at: iso(T), text: 'hello', content: [] }],
    })
    expect(claudeAiSession(old, '#0').events).toEqual([
      { kind: 'human', at: T, offset: browserOffset(T), text: 'hello' },
    ])
  })

  it('follows parent links to the current leaf when they form a tree', () => {
    const msg = (uuid: string, parent: string, sender: 'human' | 'assistant', at: number) => ({
      uuid,
      parent,
      sender,
      at: iso(at),
      text: uuid,
    })
    const ROOT = '00000000-0000-4000-8000-000000000000'
    const tree = claudeConversation({
      uuid: 'tree',
      createdAt: iso(T),
      messages: [
        msg('h1', ROOT, 'human', T),
        msg('a1', 'h1', 'assistant', T + 1),
        msg('h2-old', 'a1', 'human', T + 2),
        msg('a2-old', 'h2-old', 'assistant', T + 3),
        msg('h2', 'a1', 'human', T + 4),
        msg('a2', 'h2', 'assistant', T + 5),
        msg('a2-retry', 'h2', 'assistant', T + 6),
      ],
      leaf: 'a2',
    })
    expect(claudeBranch(tree).map((m) => m.uuid)).toEqual(['h1', 'a1', 'h2', 'a2'])
    // Without the leaf field, the last message ends the branch.
    const noLeaf = { ...tree, current_leaf_message_uuid: undefined }
    expect(claudeBranch(noLeaf).map((m) => m.uuid)).toEqual(['h1', 'a1', 'h2', 'a2-retry'])
    // Links that do not form one tree: every message, in order.
    const flat = claudeConversation({
      uuid: 'flat',
      createdAt: iso(T),
      messages: [msg('x', ROOT, 'human', T), msg('y', ROOT, 'assistant', T + 1)],
    })
    expect(claudeBranch(flat).map((m) => m.uuid)).toEqual(['x', 'y'])
  })
})
