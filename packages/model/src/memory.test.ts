import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { buildViewModel } from './build'
import { available } from './availability'
import {
  clip,
  extractObject,
  MEMORY_LIMITS,
  MEMORY_MAX_CHARS,
  memoryStoryCount,
  parseMemoryReport,
} from './memory'

const answer = readFileSync(new URL('./__tests__/memory-answer.txt', import.meta.url), 'utf8')
const answerV2 = readFileSync(new URL('./__tests__/memory-answer-v2.txt', import.meta.url), 'utf8')
const isSecret = (t: string) => /\bsk-[A-Za-z0-9]{16,}/.test(t)

describe('parseMemoryReport', () => {
  it('reads an unwrapped-memory-2 answer in full', () => {
    const r = parseMemoryReport(answerV2, { fallbackName: 'AI', isSecret })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const m = r.report
    expect(r.dropped).toBe(0)
    expect(m.aiName).toBe('Claude')
    expect(m.recall).toBe('rich')
    expect(m.portrait?.tags).toHaveLength(4)
    expect(m.topics.map((t) => t.share)).toEqual([48, 27, null])
    expect(m.topics[1]?.detail).toBeNull()
    expect(m.ritual).toMatchObject({ slot: 'late-night', catchphrase: '欸你幫我看一下這個' })
    expect(m.ritual?.hourHint).toBe('大概半夜 1 點到 3 點')
    expect(m.moments?.dumbest?.question).toContain('for 迴圈')
    expect(m.moments?.harshest?.context).toBe('期末專題 deadline 前一晚')
    expect(m.blindspot?.secretLine).toBe('第一版就已經夠好了，你只是不敢放出去。')
    expect(m.arc?.applause).toContain('上線')
    expect(m.groupChat?.messages).toHaveLength(4)
    expect(m.persona?.code).toBe('HDFI')
    expect(m.persona?.axes?.energy).toEqual({ score: 78, evidence: '一則訊息常常三段起跳' })
    expect(m.persona?.axes?.process.score).toBe(24)
    expect(m.verdicts).toHaveLength(3)
    expect(m.closing?.letter).toMatch(/^這一年/)
    expect(m.closing?.unasked).toBe('如果不重寫，我現在的作品夠不夠好？')
    expect(memoryStoryCount(m)).toBe(9)
  })

  it('reads an unwrapped-memory-1 answer into the new shape', () => {
    const r = parseMemoryReport(answer, { fallbackName: 'AI', isSecret })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const m = r.report
    expect(r.dropped).toBe(0)
    expect(m.aiName).toBe('ChatGPT')
    expect(m.recall).toBe('some')
    expect(m.portrait).toEqual({
      title: '深夜除錯師',
      line: '白天上課，晚上十一點後才開始真正的一天。',
      tags: [],
    })
    expect(m.topics).toEqual([
      { name: 'Python 作業', share: null, detail: null },
      { name: 'React 報錯', share: null, detail: null },
      { name: '要不要轉系', share: null, detail: null },
    ])
    // `peak` and `catchphrase` become one ritual.
    expect(m.ritual).toEqual({
      slot: 'late-night',
      hourHint: null,
      scene: '你最常在半夜一點出現，而且開頭幾乎都是「救命」。',
      catchphrase: '再簡單一點',
      catchphraseNote: '你說了好多次，我也真的越講越短了。',
    })
    // `dumbest` and `harshest` become the moments.
    expect(m.moments?.dumbest?.comment).toBe('答案是 range(0)。我們都有過那一天。')
    expect(m.moments?.harshest?.quote).toBe('你可以不要再亂改我的 code 了嗎')
    expect(m.groupChat?.messages).toHaveLength(3)
    // Lower-case code is accepted and normalised; v1 has no axes.
    expect(m.persona).toEqual({ code: 'HAFI', why: '話多、講感覺、邊做邊改。', axes: null })
    expect(m.verdicts).toHaveLength(3)
    expect(m.closing).toEqual({ letter: null, unasked: '我真正想做的是什麼樣的軟體？' })
    // v1 had nothing for the blind spot or the arc: those pages skip.
    expect(m.blindspot).toBeNull()
    expect(m.arc).toBeNull()
    expect(memoryStoryCount(m)).toBe(7)
  })

  it('builds a v1 ritual from only one of peak and catchphrase', () => {
    const onlyPhrase = parseMemoryReport(
      JSON.stringify({ catchphrase: { phrase: '救命', comment: '又來了' } }),
      { fallbackName: 'AI' },
    )
    expect(onlyPhrase.ok && onlyPhrase.report.ritual).toEqual({
      slot: null,
      hourHint: null,
      scene: null,
      catchphrase: '救命',
      catchphraseNote: '又來了',
    })
    const onlyPeak = parseMemoryReport(
      JSON.stringify({ peak: { slot: 'noon', comment: '吃飯時間' } }),
      { fallbackName: 'AI' },
    )
    expect(onlyPeak.ok && onlyPeak.report.ritual?.slot).toBe('noon')
    expect(onlyPeak.ok && onlyPeak.report.ritual?.catchphrase).toBeNull()
  })

  it('keeps a ritual with a catchphrase alone, and drops a slot without its scene', () => {
    const r = parseMemoryReport(
      JSON.stringify({
        ritual: { slot: 'dawn', hourHint: '五點', scene: null, catchphrase: '早', catchphraseNote: null },
      }),
      { fallbackName: 'AI' },
    )
    expect(r.ok && r.report.ritual).toEqual({
      slot: null,
      hourHint: null,
      scene: null,
      catchphrase: '早',
      catchphraseNote: null,
    })
    const none = parseMemoryReport(
      JSON.stringify({ ritual: { slot: 'dawn', scene: null }, verdicts: ['好'] }),
      { fallbackName: 'AI' },
    )
    expect(none.ok && none.report.ritual).toBeNull()
    expect(none.ok && none.dropped).toBe(1)
  })

  it('keeps one moment when the other is missing', () => {
    const r = parseMemoryReport(
      JSON.stringify({ moments: { dumbest: null, harshest: { quote: 'q', context: 'c', comment: 'k' } } }),
      { fallbackName: 'AI' },
    )
    expect(r.ok && r.report.moments).toEqual({
      dumbest: null,
      harshest: { quote: 'q', context: 'c', comment: 'k' },
    })
  })

  it('keeps the persona but drops axes that contradict the code or lack a score', () => {
    const base = { code: 'HDFI', why: '理由' }
    const axes = {
      energy: { score: 80, evidence: 'e' },
      detail: { score: 70 },
      tone: { score: 60, evidence: 't' },
      process: { score: 20, evidence: 'p' },
    }
    const good = parseMemoryReport(JSON.stringify({ persona: { ...base, axes } }), {
      fallbackName: 'AI',
    })
    expect(good.ok && good.report.persona?.axes?.detail).toEqual({ score: 70, evidence: null })
    const flipped = parseMemoryReport(
      JSON.stringify({ persona: { ...base, axes: { ...axes, energy: { score: 10 } } } }),
      { fallbackName: 'AI' },
    )
    expect(flipped.ok && flipped.report.persona).toEqual({ ...base, axes: null })
    expect(flipped.ok && flipped.dropped).toBe(1)
    const partial = parseMemoryReport(
      JSON.stringify({ persona: { ...base, axes: { energy: { score: 90 } } } }),
      { fallbackName: 'AI' },
    )
    expect(partial.ok && partial.report.persona?.axes).toBeNull()
    // Out-of-range scores are clamped.
    const wide = parseMemoryReport(
      JSON.stringify({ persona: { ...base, axes: { ...axes, energy: { score: 180 } } } }),
      { fallbackName: 'AI' },
    )
    expect(wide.ok && wide.report.persona?.axes?.energy.score).toBe(100)
  })

  it('clamps topic shares into 1–100 and caps tags and topics', () => {
    const r = parseMemoryReport(
      JSON.stringify({
        portrait: { title: 't', line: 'l', tags: ['a', 'b', 'c', 'd', 'e'] },
        topics: [
          { name: 'a', share: 250 },
          { name: 'b', share: -3 },
          { name: 'c', share: 'many' },
          { name: 'd', share: 10 },
        ],
      }),
      { fallbackName: 'AI' },
    )
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.report.portrait?.tags).toEqual(['a', 'b', 'c', 'd'])
    expect(r.report.topics.map((t) => t.share)).toEqual([100, null, null])
  })

  it('needs surface, underneath and analysis for a blind spot, and before and after for an arc', () => {
    const r = parseMemoryReport(
      JSON.stringify({
        blindspot: { surface: 's', underneath: null, analysis: 'a', secretLine: 'x' },
        arc: { before: 'b', after: 'a', turningPoint: null },
      }),
      { fallbackName: 'AI' },
    )
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.report.blindspot).toBeNull()
    expect(r.report.arc).toEqual({ before: 'b', after: 'a', turningPoint: null, applause: null })
    expect(r.dropped).toBe(1)
  })

  it('drops a secret line that looks like a key, and keeps the rest of the blind spot', () => {
    const r = parseMemoryReport(
      JSON.stringify({
        blindspot: {
          surface: 's',
          underneath: 'u',
          analysis: 'a',
          secretLine: 'sk-abcdefghijklmnopqrstuv',
        },
      }),
      { fallbackName: 'AI', isSecret },
    )
    expect(r.ok && r.report.blindspot).toEqual({
      surface: 's',
      underneath: 'u',
      analysis: 'a',
      secretLine: null,
    })
    expect(r.ok && r.dropped).toBe(1)
  })

  it('reads a closing without a letter, and a long answer within its cap', () => {
    const r = parseMemoryReport(JSON.stringify({ closing: { letter: null, unasked: '問題？' } }), {
      fallbackName: 'AI',
    })
    expect(r.ok && r.report.closing).toEqual({ letter: null, unasked: '問題？' })
    expect(MEMORY_MAX_CHARS).toBe(40_000)
    const padded = `${' '.repeat(25_000)}${JSON.stringify({ closing: { unasked: '還在嗎？' } })}`
    const far = parseMemoryReport(padded, { fallbackName: 'AI' })
    expect(far.ok && far.report.closing?.unasked).toBe('還在嗎？')
  })

  it('prefers the name the person picked over the one the AI gives itself', () => {
    const r = parseMemoryReport(answer, { aiName: 'Claude', fallbackName: 'AI' })
    expect(r.ok && r.report.aiName).toBe('Claude')
  })

  it('repairs smart quotes', () => {
    const r = parseMemoryReport('{“closing”: {“unasked”: “為什麼？”}}', { fallbackName: 'AI' })
    expect(r.ok && r.report.closing?.unasked).toBe('為什麼？')
  })

  it('drops a field that looks like it carries a key, and only that field', () => {
    const json = JSON.stringify({
      dumbest: { question: 'my key is sk-abcdefghijklmnopqrstuv', comment: 'oops' },
      unasked: '下一步？',
    })
    const r = parseMemoryReport(json, { fallbackName: 'AI', isSecret })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.report.moments).toBeNull()
    expect(r.report.closing?.unasked).toBe('下一步？')
    expect(r.dropped).toBeGreaterThan(0)
  })

  it('cuts long text to its budget instead of refusing it', () => {
    const long = '很'.repeat(200)
    const r = parseMemoryReport(JSON.stringify({ closing: { unasked: long, letter: long } }), {
      fallbackName: 'AI',
    })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const count = (t: string) => [...new Intl.Segmenter().segment(t)].length
    expect(count(r.report.closing!.unasked)).toBe(MEMORY_LIMITS.unasked)
    expect(count(r.report.closing!.letter!)).toBe(MEMORY_LIMITS.letter)
    expect(r.report.closing!.unasked.endsWith('…')).toBe(true)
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
  const r = parseMemoryReport(answerV2, { fallbackName: 'AI' })
  if (!r.ok) throw new Error('fixture')
  const vm = buildViewModel(null, null, { memory: r.report })

  it('plays the prologue, the memory stories (with its verdict) and act 3, and nothing from data', () => {
    expect(vm.meta.has.memory).toBe(true)
    expect(available(vm, 'prologue-computing')).toBe(true)
    for (const id of [
      'memory-portrait',
      'memory-topics',
      'memory-ritual',
      'memory-moments',
      'memory-blindspot',
      'memory-arc',
      'memory-group-chat',
      'memory-persona',
      'memory-verdict',
      'memory-unasked',
      'bring-your-question',
      'credits',
    ] as const)
      expect([id, available(vm, id)]).toEqual([id, true])
    for (const id of [
      'first-answer',
      'agent-lineup',
      'agent-persona',
      'three-whys',
      'agent-verdict',
    ] as const)
      expect([id, available(vm, id)]).toEqual([id, false])
  })

  it('signs its verdicts and the Chat card with the web AI, and leaves the agent ones alone', () => {
    const v = vm['memory-verdict']
    expect(v.ok && v.value.aiName).toBe('Claude')
    expect(vm.meta.verdictAgent).toBeNull()
    expect(vm.cards.C.ok).toBe(false)
    expect(vm.cards.CHAT.ok && vm.cards.CHAT.value.aiName).toBe('Claude')
    expect(vm.cards.CHAT.ok && vm.cards.CHAT.value.text).toBe(v.ok ? v.value.verdicts[0] : null)
  })

  it('puts the picked Chat verdict on the Chat card', () => {
    const picked = buildViewModel(null, null, {
      memory: r.report,
      selections: { memoryVerdictIndex: 1 },
    })
    const v = picked['memory-verdict']
    expect(picked.cards.CHAT.ok && picked.cards.CHAT.value.text).toBe(
      v.ok ? (v.value.verdicts[1] ?? v.value.verdicts.at(-1)) : null,
    )
  })

  it('makes the B card from what the web AI thinks, with its axes', () => {
    const b = vm.cards.B
    const p = vm['memory-persona']
    expect(b.ok && b.value.basis).toBe('memory')
    expect(b.ok && b.value.aiName).toBe('Claude')
    expect(b.ok && b.value.code).toBe(p.ok ? p.value.code : null)
    if (b.ok && p.ok && p.value.axes) {
      expect(b.value.axes?.map((a) => a.position.permille)).toEqual([
        p.value.axes.energy.score * 10,
        p.value.axes.detail.score * 10,
        p.value.axes.tone.score * 10,
        p.value.axes.process.score * 10,
      ])
    }
  })

  it('keeps the own-question card out when the web AI wrote verdicts', () => {
    const own = buildViewModel(null, null, { memory: r.report, selections: { question: '為什麼？' } })
    expect(own.cards.C.ok).toBe(false)
  })
})

describe('buildViewModel with a v1 memory report', () => {
  const r = parseMemoryReport(answer, { fallbackName: 'AI' })
  if (!r.ok) throw new Error('fixture')
  const vm = buildViewModel(null, null, { memory: r.report })

  it('plays the pages v1 can fill and skips the blind spot and the arc', () => {
    expect(available(vm, 'memory-ritual')).toBe(true)
    expect(available(vm, 'memory-moments')).toBe(true)
    expect(available(vm, 'memory-unasked')).toBe(true)
    expect(available(vm, 'memory-blindspot')).toBe(false)
    expect(available(vm, 'memory-arc')).toBe(false)
    const persona = vm['memory-persona']
    expect(persona.ok && persona.value.axes).toBeNull()
  })
})
