// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { chatgptSession, currentBranch, isChatGptConversation } from './chatgpt'
import { gptConversation, gptPreamble } from './fixtures.test-helper'
import { isClaudeAiConversation } from './claude-ai'
import { browserOffset } from './time'

const T = Date.UTC(2026, 2, 2, 1) / 1000

/** A conversation with an edited prompt, a regenerated answer and a python run. */
const conversation = gptConversation({
  id: 'conv-1',
  createTime: T,
  defaultModel: 'gpt-4o',
  messages: [
    ...gptPreamble(T),
    { id: 'u1', role: 'user', at: T + 10, text: 'Why does my effect run twice?' },
    { id: 'a1', role: 'assistant', at: T + 20, text: 'Strict mode mounts twice.', model: 'gpt-4o' },
    // The first version of the next prompt and its answer: an abandoned branch.
    { id: 'u2-old', role: 'user', at: T + 60, text: 'show me the old way' },
    { id: 'a2-old', role: 'assistant', at: T + 70, text: 'Old answer.', model: 'gpt-4o' },
    // The edited prompt, a sibling of u2-old.
    { id: 'u2', parent: 'a1', role: 'user', at: T + 90, text: '不對，再試一次' },
    // An answer that was regenerated: a1-first is replaced by a2 (siblings).
    { id: 'a2-first', role: 'assistant', at: T + 100, text: 'First try.', model: 'gpt-4o' },
    {
      id: 'a2',
      parent: 'u2',
      role: 'assistant',
      at: T + 110,
      contentType: 'code',
      text: 'print(1 + 1)',
      recipient: 'python',
      model: 'gpt-4o',
    },
    {
      id: 't2',
      role: 'tool',
      name: 'python',
      at: T + 111,
      contentType: 'execution_output',
      text: '2',
    },
    { id: 'a3', role: 'assistant', at: T + 112, text: 'It prints 2.', model: 'o3-mini' },
    // Voice-only and image-only messages carry no typed text.
    {
      id: 'u3',
      role: 'user',
      at: T + 200,
      contentType: 'multimodal_text',
      parts: [{ content_type: 'image_asset_pointer', asset_pointer: 'file-service://x' }],
    },
    // A reply with no model_slug falls back to the conversation default.
    { id: 'a4', role: 'assistant', at: T + 210, text: 'Nice picture.' },
    // Memory context the client adds is not part of the conversation.
    {
      id: 'mem',
      role: 'user',
      at: T + 220,
      contentType: 'model_editable_context',
      text: 'remembered facts',
    },
  ],
})

describe('ChatGPT conversation', () => {
  it('is told apart by content', () => {
    expect(isChatGptConversation(conversation)).toBe(true)
    expect(isClaudeAiConversation(conversation)).toBe(false)
    expect(isChatGptConversation({ chat_messages: [] })).toBe(false)
  })

  it('reads only the branch that ends at current_node', () => {
    expect(currentBranch(conversation).map((m) => m.id)).toEqual([
      'sys',
      'ctx',
      'u1',
      'a1',
      'u2',
      'a2',
      't2',
      'a3',
      'u3',
      'a4',
      'mem',
    ])
  })

  it('becomes one session of typed messages, shown answers and tool calls', () => {
    const s = chatgptSession(conversation, '#0')
    expect(s).toMatchObject({ agent: 31, id: 'conv-1', human: true, plan: false })
    const o = (at: number) => browserOffset(at)
    expect(s.events).toEqual([
      { kind: 'human', at: T + 10, offset: o(T + 10), text: 'Why does my effect run twice?' },
      { kind: 'reply', at: T + 20, offset: o(T + 20), model: 'gpt-4o' },
      { kind: 'human', at: T + 90, offset: o(T + 90), text: '不對，再試一次' },
      { kind: 'tool', at: T + 111, offset: o(T + 111), name: 'python' },
      { kind: 'reply', at: T + 112, offset: o(T + 112), model: 'o3-mini' },
      { kind: 'reply', at: T + 210, offset: o(T + 210), model: 'gpt-4o' },
    ])
  })

  it('falls back to the newest branch without a usable current_node', () => {
    const lost = { ...conversation, current_node: 'gone' }
    expect(currentBranch(lost).map((m) => m.id)).toEqual(
      currentBranch(conversation).map((m) => m.id),
    )
    const none = { ...conversation, current_node: null }
    expect(currentBranch(none).at(-1)?.id).toBe('mem')
  })

  it('times a message without create_time by the one before it', () => {
    const c = gptConversation({
      id: 'c',
      createTime: T,
      messages: [
        { id: 'u1', role: 'user', at: null, text: 'first' },
        { id: 'a1', role: 'assistant', at: T + 5, text: 'ok' },
        { id: 'u2', role: 'user', at: null, text: 'second' },
      ],
    })
    expect(chatgptSession(c, '#0').events.map((e) => [e.kind, e.at])).toEqual([
      ['human', T],
      ['reply', T + 5],
      ['human', T + 5],
    ])
  })
})
