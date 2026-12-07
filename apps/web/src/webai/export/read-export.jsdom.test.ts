// The page-side tests run under jsdom, whose Blob has no stream(): the reader must still work
// there (index.ts falls back to the page when there is no Worker, as in jsdom).
import { describe, expect, it } from 'vitest'

import { claudeConversation, gptConversation, iso, makeZip } from './fixtures.test-helper'
import { readExport } from './index'

const T = Date.UTC(2026, 6, 1, 12) / 1000

describe('readExport under jsdom', () => {
  it('reads a bare conversations.json and a zip', async () => {
    expect(typeof Worker).toBe('undefined')
    const claude = claudeConversation({
      uuid: 'c',
      createdAt: iso(T),
      messages: [
        { sender: 'human', at: iso(T), text: 'hi' },
        { sender: 'assistant', at: iso(T + 5), text: 'hello' },
      ],
    })
    const bare = await readExport(new Blob([JSON.stringify([claude])]))
    expect(bare).toMatchObject({ kind: 'ok', source: 'claude-ai', messages: 1 })

    const gpt = gptConversation({
      id: 'g',
      createTime: T,
      messages: [{ id: 'u', role: 'user', at: T, text: 'hi' }],
    })
    const zip = await makeZip([{ name: 'conversations.json', data: JSON.stringify([gpt]) }])
    expect(await readExport(zip)).toMatchObject({ kind: 'ok', source: 'chatgpt', messages: 1 })
  })
})
