import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { buildViewModel } from './build'
import { available } from './availability'
import { clip, extractObject, MEMORY_LIMITS, parseMemoryReport } from './memory'

const answer = readFileSync(new URL('./__tests__/memory-answer.txt', import.meta.url), 'utf8')
const isSecret = (t: string) => /\bsk-[A-Za-z0-9]{16,}/.test(t)

describe('parseMemoryReport', () => {
  it('reads an answer wrapped in prose and a code fence, with a trailing comma', () => {
    const r = parseMemoryReport(answer, { fallbackName: 'AI', isSecret })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.dropped).toBe(0)
    expect(r.report.aiName).toBe('ChatGPT')
    expect(r.report.recall).toBe('some')
    expect(r.report.topics).toEqual(['Python 作業', 'React 報錯', '要不要轉系'])
    expect(r.report.peak?.slot).toBe('late-night')
    expect(r.report.groupChat?.messages).toHaveLength(3)
    // Lower-case code is accepted and normalised.
    expect(r.report.persona?.code).toBe('HAFI')
    expect(r.report.verdicts).toHaveLength(3)
    expect(r.report.unasked).toBe('我真正想做的是什麼樣的軟體？')
  })

  it('prefers the name the person picked over the one the AI gives itself', () => {
    const r = parseMemoryReport(answer, { aiName: 'Claude', fallbackName: 'AI' })
    expect(r.ok && r.report.aiName).toBe('Claude')
  })

  it('repairs smart quotes', () => {
    const r = parseMemoryReport('{“unasked”: “為什麼？”}', { fallbackName: 'AI' })
    expect(r.ok && r.report.unasked).toBe('為什麼？')
  })

  it('drops a field that looks like it carries a key, and only that field', () => {
    const json = JSON.stringify({
      dumbest: { question: 'my key is sk-abcdefghijklmnopqrstuv', comment: 'oops' },
      unasked: '下一步？',
    })
    const r = parseMemoryReport(json, { fallbackName: 'AI', isSecret })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.report.dumbest).toBeNull()
    expect(r.report.unasked).toBe('下一步？')
    expect(r.dropped).toBeGreaterThan(0)
  })

  it('cuts long text to its budget instead of refusing it', () => {
    const long = '很'.repeat(200)
    const r = parseMemoryReport(JSON.stringify({ unasked: long }), { fallbackName: 'AI' })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect([...new Intl.Segmenter().segment(r.report.unasked!)].length).toBe(MEMORY_LIMITS.unasked)
    expect(r.report.unasked!.endsWith('…')).toBe(true)
  })

  it('treats placeholders as "does not remember"', () => {
    const r = parseMemoryReport(
      JSON.stringify({ dumbest: { question: 'null', comment: '' }, unasked: 'unknown' }),
      { fallbackName: 'AI' },
    )
    expect(r).toEqual({ ok: false, error: 'empty' })
  })

  it('refuses text without an object, and broken JSON', () => {
    expect(parseMemoryReport('我不記得你', { fallbackName: 'AI' })).toEqual({
      ok: false,
      error: 'not-found',
    })
    expect(parseMemoryReport('{ unasked: 為什麼 }', { fallbackName: 'AI' })).toEqual({
      ok: false,
      error: 'not-json',
    })
  })

  it('rejects an invalid persona code and a one-line group chat', () => {
    const r = parseMemoryReport(
      JSON.stringify({
        persona: { code: 'ABCD', why: 'x' },
        groupChat: { name: 'g', messages: [{ from: 'a', text: 'b' }] },
        unasked: 'q',
      }),
      { fallbackName: 'AI' },
    )
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.report.persona).toBeNull()
    expect(r.report.groupChat).toBeNull()
    expect(r.dropped).toBe(2)
  })
})

describe('helpers', () => {
  it('extractObject skips braces inside strings', () => {
    expect(extractObject('x {"a": "}{"} y')).toBe('{"a": "}{"}')
  })
  it('clip collapses whitespace', () => {
    expect(clip('  a \n b  ', 10)).toBe('a b')
  })
})

describe('buildViewModel with a memory report only', () => {
  const r = parseMemoryReport(answer, { fallbackName: 'AI' })
  if (!r.ok) throw new Error('fixture')
  const vm = buildViewModel(null, null, { memory: r.report })

  it('plays the prologue, the memory stories and act 3, and nothing from data', () => {
    expect(vm.meta.has.memory).toBe(true)
    expect(available(vm, 'prologue-computing')).toBe(true)
    for (const id of [
      'memory-portrait',
      'memory-topics',
      'memory-peak-time',
      'memory-dumbest',
      'memory-harshest',
      'memory-catchphrase',
      'memory-group-chat',
      'memory-persona',
      'memory-unasked',
      'agent-verdict',
      'bring-your-question',
      'credits',
    ] as const)
      expect([id, available(vm, id)]).toEqual([id, true])
    for (const id of ['first-answer', 'agent-lineup', 'agent-persona', 'three-whys'] as const)
      expect([id, available(vm, id)]).toEqual([id, false])
  })

  it('signs the verdicts and card C with the web AI', () => {
    const v = vm['agent-verdict']
    expect(v.ok && v.value.agentName).toBe('ChatGPT')
    expect(vm.meta.verdictAgent?.name).toBe('ChatGPT')
    expect(vm.cards.C.ok && vm.cards.C.value.agentName).toBe('ChatGPT')
  })
})
