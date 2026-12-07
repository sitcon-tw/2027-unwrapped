// @vitest-environment node
import {
  AgentKey,
  decode,
  DICT_VERSIONS,
  encode,
  localTime,
  MetaKey,
  validatePayloadV1,
} from '@unwrapped/codec'
import { buildViewModel } from '@unwrapped/model'
import { describe, expect, it } from 'vitest'

import {
  claudeConversation,
  type GptMessage,
  gptConversation,
  gptPreamble,
  iso,
  makeZip,
} from './fixtures.test-helper'
import { readExport, type ExportProgress, type ExportResult } from './index'
import { readExportHere } from './read'
import { browserOffset } from './time'

const DAY = 86400
/** 2026-03-02 01:00 UTC: inside the year in every time zone. */
const T = Date.UTC(2026, 2, 2, 1) / 1000
const T2025 = Date.UTC(2025, 5, 15, 12) / 1000

/** What people type into a chat: both languages, questions, thanks, code, numbered specs. */
const PROMPTS = [
  '幫我寫一個 TypeScript 的 debounce 函式',
  'why does `useEffect` run twice in dev?',
  '不對，還是不行',
  'thanks! 這樣就好了',
  '1. 讀檔\n2. 解析 JSON\n3. 輸出統計',
  'Error: Cannot find module "x" at line 12，怎麼辦？',
  'can you explain closures?',
  '你確定嗎？',
  'no, use vitest instead',
  'please summarize this paragraph for me',
]
const SECRET_WORD = 'debounce'

const CONVERSATIONS = 12
const PER_CONVERSATION = 3
const MESSAGES = CONVERSATIONS * PER_CONVERSATION

const startOf = (i: number) => T + i * 3 * DAY + (i % 5) * 3600

function gptBulk(): Record<string, unknown>[] {
  return Array.from({ length: CONVERSATIONS }, (_, i) => {
    const at = startOf(i)
    const turns = Array.from({ length: PER_CONVERSATION }, (_, k): GptMessage[] => [
      { id: `u${k}`, role: 'user', at: at + k * 120, text: PROMPTS[(i * 3 + k) % PROMPTS.length] },
      {
        id: `a${k}`,
        role: 'assistant',
        at: at + k * 120 + 30,
        text: 'Here you go.',
        model: k === 2 ? 'o3' : 'gpt-4o',
      },
    ]).flat()
    return gptConversation({
      id: `g${i}`,
      createTime: at,
      messages: [...gptPreamble(at), ...turns],
    })
  })
}

const gpt2025 = gptConversation({
  id: 'g-old',
  createTime: T2025,
  messages: [
    { id: 'u', role: 'user', at: T2025, text: 'a question from last year' },
    { id: 'a', role: 'assistant', at: T2025 + 9, text: 'an answer', model: 'gpt-4o' },
  ],
})

function claudeBulk(): Record<string, unknown>[] {
  return Array.from({ length: CONVERSATIONS }, (_, i) => {
    const at = startOf(i)
    return claudeConversation({
      uuid: `c${i}`,
      createdAt: iso(at),
      messages: Array.from({ length: PER_CONVERSATION }, (_, k) => [
        {
          sender: 'human' as const,
          at: iso(at + k * 120),
          text: PROMPTS[(i + k) % PROMPTS.length],
        },
        {
          sender: 'assistant' as const,
          at: iso(at + k * 120 + 30),
          text: 'Sure.',
          content: [
            { type: 'text', text: 'Sure.' },
            ...(k === 0 ? [{ type: 'tool_use', name: 'web_search', input: {} }] : []),
          ],
        },
      ]).flat(),
    })
  })
}

const claude2025 = claudeConversation({
  uuid: 'c-old',
  createdAt: iso(T2025),
  messages: [{ sender: 'human', at: iso(T2025), text: 'old question' }],
})

const json = (v: unknown) => JSON.stringify(v)
const lastAt = startOf(CONVERSATIONS - 1) + (PER_CONVERSATION - 1) * 120
const dayOf = (at: number) => localTime(at, browserOffset(at)).day

function ok(r: ExportResult): Extract<ExportResult, { kind: 'ok' }> {
  if (r.kind !== 'ok') throw new Error(`expected ok, got ${r.reason}`)
  return r
}

async function chatgptZip(): Promise<Blob> {
  return makeZip([
    { name: 'user.json', data: '{"id":"user-1","email":"someone@example.com"}', method: 'store' },
    { name: 'conversations.json', data: json([...gptBulk(), gpt2025]) },
    { name: 'chat.html', data: '<html><body>chat</body></html>' },
    { name: 'file-abc123.png', data: new Uint8Array([0x89, 0x50, 0x4e, 0x47]), method: 'store' },
    { name: '__MACOSX/._conversations.json', data: 'not json', method: 'store' },
  ])
}

describe('readExport: ChatGPT', () => {
  it('turns the export zip into a valid payload of meta and the agent module', async () => {
    const started = Date.now()
    const r = ok(await readExport(await chatgptZip()))
    expect(r.source).toBe('chatgpt')
    expect(r.conversations).toBe(CONVERSATIONS)
    expect(r.messages).toBe(MESSAGES)
    expect(r.range).toEqual({ first: T, last: lastAt })

    const p = r.payload
    expect(validatePayloadV1(p)).toEqual([])
    expect(Object.keys(p)).toEqual(['0', '2'])
    const meta = p[0]
    expect(meta[MetaKey.collector]).toBe('web-export')
    expect(meta[MetaKey.agent]).toBe(0)
    expect(meta[MetaKey.nonce]).toBe(0)
    expect(meta[MetaKey.modules]).toEqual([2])
    expect(meta[MetaKey.ranges]).toEqual([[36, dayOf(T), dayOf(lastAt)]])
    expect(meta[MetaKey.dicts]).toEqual(DICT_VERSIONS)
    expect(meta[MetaKey.year]).toBe(2026)
    expect(meta[MetaKey.generatedAt] * 1000).toBeGreaterThanOrEqual(started - 1000)
    expect(meta[MetaKey.tzOffset]).toBe(browserOffset(meta[MetaKey.generatedAt]))

    const a = p[2]!
    expect(a[AgentKey.usage]).toEqual([[31, CONVERSATIONS, MESSAGES, MESSAGES]])
    expect(a[AgentKey.sessions]).toBe(CONVERSATIONS)
    expect(a[AgentKey.transcriptMessages]).toBe(MESSAGES)
    expect(a[AgentKey.replies]).toBe(MESSAGES)
    // gpt-4o is in the GPT-4 family (7), o3 in the o-series (8).
    expect(a[AgentKey.models]).toEqual([
      [7, CONVERSATIONS * 2],
      [8, CONVERSATIONS],
    ])
    expect(a[AgentKey.interrupts]).toBe(0)
    expect(a[AgentKey.planSessions]).toBe(0)
    expect(a[AgentKey.firstRequest]).toEqual([T, browserOffset(T)])
    expect(a[AgentKey.firstAgent]).toBe(31)
    expect(a[AgentKey.firstText]).toBeUndefined()
    expect(a[AgentKey.questions]).toBeGreaterThan(0)
    expect(a[AgentKey.axes][3]).toBeGreaterThan(0)
  })

  it('keeps no message text in what it returns', async () => {
    const r = await readExport(await chatgptZip())
    const out = json(r)
    expect(out).not.toContain(SECRET_WORD)
    expect(out).not.toContain('Here you go')
    expect(out).not.toContain('custom instructions')
  })

  it('round-trips through the SC42 string', async () => {
    const { payload } = ok(await readExport(await chatgptZip()))
    const decoded = await decode(await encode(payload))
    if (!decoded.ok) throw new Error(decoded.error.kind)
    expect(decoded.payload).toEqual(JSON.parse(json(payload)))
  })

  it('feeds the agent stories', async () => {
    const { payload } = ok(await readExport(await chatgptZip()))
    const vm = buildViewModel(payload, null)
    const lineup = vm['agent-lineup']
    const persona = vm['agent-persona']
    if (!lineup.ok || !persona.ok) throw new Error('agent sections missing')
    expect(lineup.value.agents.map((x) => x.name)).toEqual(['ChatGPT'])
    expect(lineup.value.models.map((x) => x.name)).toEqual(['GPT-4 family', 'OpenAI o-series'])
    expect(lineup.value.messages).toBe(MESSAGES)
    expect(lineup.value.range).not.toBeNull()
    expect(persona.value.code).toMatch(/^[HL][DA][MF][IJ]$/)
    expect(vm.meta.has.agent).toBe(true)
  })

  it('reads conversations split over several files in a zip64 archive, once each', async () => {
    const all = gptBulk()
    const blob = await makeZip(
      [
        { name: 'export/conversations-000.json', data: json([...all.slice(0, 6), gpt2025]) },
        // g0 again: a conversation must count once.
        { name: 'export/conversations-001.json', data: json([...all.slice(6), all[0]]) },
        { name: 'export/shared_conversations.json', data: '[]' },
      ],
      { zip64: true },
    )
    const r = ok(await readExport(blob))
    expect(r.conversations).toBe(CONVERSATIONS)
    expect(r.messages).toBe(MESSAGES)
  })

  it('accepts a bare conversations.json, whatever the file is called', async () => {
    const file = new File([json([...gptBulk(), gpt2025])], 'export.txt', { type: 'text/plain' })
    expect(ok(await readExport(file)).messages).toBe(MESSAGES)
  })

  it('counts another year on request', async () => {
    const r = ok(await readExport(await chatgptZip(), { year: 2025 }))
    expect(r.messages).toBe(1)
    expect(r.payload[0][MetaKey.year]).toBe(2025)
  })
})

describe('readExport: Claude.ai', () => {
  it('reads a bare conversations.json', async () => {
    const r = ok(await readExport(new Blob([json([...claudeBulk(), claude2025])])))
    expect(r.source).toBe('claude-ai')
    expect(r.conversations).toBe(CONVERSATIONS)
    expect(r.messages).toBe(MESSAGES)
    const a = r.payload[2]!
    expect(a[AgentKey.usage]).toEqual([[32, CONVERSATIONS, MESSAGES, MESSAGES]])
    expect(a[AgentKey.models]).toEqual([])
    // web_search is WebSearch (9) in tools.json.
    expect(a[AgentKey.tools]).toEqual([[9, CONVERSATIONS]])
    expect(r.payload[0][MetaKey.ranges]).toEqual([[37, dayOf(T), dayOf(lastAt)]])
    expect(validatePayloadV1(r.payload)).toEqual([])
  })

  it('reads the export zip and feeds the agent stories', async () => {
    const blob = await makeZip([
      { name: 'users.json', data: '[{"uuid":"u"}]', method: 'store' },
      { name: 'projects.json', data: '[]', method: 'store' },
      { name: 'conversations.json', data: json(claudeBulk()), method: 'store' },
    ])
    const { payload } = ok(await readExport(blob))
    const vm = buildViewModel(payload, null)
    const lineup = vm['agent-lineup']
    if (!lineup.ok || !vm['agent-persona'].ok) throw new Error('agent sections missing')
    expect(lineup.value.agents.map((x) => x.name)).toEqual(['Claude'])
    expect(lineup.value.models).toEqual([])
  })
})

describe('readExport: errors', () => {
  const reason = async (file: Blob, opts?: Parameters<typeof readExportHere>[1]) => {
    const r = await readExportHere(file, opts)
    return r.kind === 'error' ? r.reason : 'ok'
  }

  it('not-an-export', async () => {
    expect(await reason(new Blob(['hello, world']))).toBe('not-an-export')
    expect(await reason(new Blob(['{"conversations": []}']))).toBe('not-an-export')
    expect(await reason(new Blob(['[{"title": "something else"}]']))).toBe('not-an-export')
    expect(await reason(new Blob(['[1, 2, 3]']))).toBe('not-an-export')
    const noConversations = await makeZip([{ name: 'user.json', data: '{}' }])
    expect(await reason(noConversations)).toBe('not-an-export')
  })

  it('too-large', async () => {
    const huge = new Blob(['[]'])
    Object.defineProperty(huge, 'size', { value: 2 * 1024 ** 3 })
    const r = await readExport(huge)
    expect(r).toEqual({ kind: 'error', reason: 'too-large' })
    const zip = await chatgptZip()
    expect(await reason(zip, { limits: { entryBytes: 10_000 } })).toBe('too-large')
    expect(await reason(zip, { limits: { conversationBytes: 1000 } })).toBe('too-large')
  })

  it('no-messages-in-year', async () => {
    expect(await reason(new Blob([json([gpt2025])]))).toBe('no-messages-in-year')
    expect(await reason(new Blob([json([claude2025])]))).toBe('no-messages-in-year')
    expect(await reason(new Blob(['[]']))).toBe('no-messages-in-year')
  })

  it('unreadable', async () => {
    const good = json(gptBulk())
    // Cut short, or broken JSON inside an element.
    expect(await reason(new Blob([good.slice(0, good.length - 100)]))).toBe('unreadable')
    expect(await reason(new Blob(['[{"mapping": {}}, {"mapping": {},}]']))).toBe('unreadable')
    // A zip missing its end.
    const zip = await chatgptZip()
    expect(await reason(zip.slice(0, zip.size - 40))).toBe('unreadable')
  })
})

describe('readExport: progress and abort', () => {
  it('reports reading, parsing and counting in order', async () => {
    const seen: ExportProgress[] = []
    ok(await readExport(await chatgptZip(), { onProgress: (p) => seen.push(p) }))
    const phases = [...new Set(seen.map((p) => p.phase))]
    expect(phases).toEqual(['reading', 'parsing', 'counting'])
    const parsing = seen.filter((p) => p.phase === 'parsing')
    expect(parsing.at(-1)!.done).toBe(parsing.at(-1)!.total)
    expect(seen.at(-1)).toEqual({ phase: 'counting', done: 1, total: 1 })
  })

  it('rejects with the abort reason', async () => {
    const zip = await chatgptZip()
    const before = new AbortController()
    before.abort()
    await expect(readExport(zip, { signal: before.signal })).rejects.toMatchObject({
      name: 'AbortError',
    })
    const during = new AbortController()
    const run = readExport(zip, {
      signal: during.signal,
      onProgress: (p) => {
        if (p.phase === 'parsing') during.abort()
      },
    })
    await expect(run).rejects.toMatchObject({ name: 'AbortError' })
  })
})
