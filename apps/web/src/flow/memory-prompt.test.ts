import { MEMORY_MARKER, MEMORY_MARKER_V1, parseMemoryReport } from '@unwrapped/model'
import { describe, expect, it } from 'vitest'

import { buildMemoryPrompt, memoryPlaceholders } from './memory-prompt'

describe('buildMemoryPrompt', () => {
  const prompt = buildMemoryPrompt()

  it('asks for the marker and every field the parser reads', () => {
    expect(prompt).toContain(MEMORY_MARKER)
    for (const key of [
      'ai',
      'recall',
      'portrait',
      'tags',
      'topics',
      'share',
      'detail',
      'ritual',
      'slot',
      'hourHint',
      'scene',
      'catchphrase',
      'catchphraseNote',
      'moments',
      'dumbest',
      'harshest',
      'blindspot',
      'surface',
      'underneath',
      'analysis',
      'secretLine',
      'arc',
      'before',
      'after',
      'turningPoint',
      'applause',
      'groupChat',
      'persona',
      'axes',
      'energy',
      'tone',
      'process',
      'evidence',
      'verdicts',
      'closing',
      'letter',
      'unasked',
    ])
      expect(prompt).toContain(`"${key}"`)
  })

  it('asks for the new marker only', () => {
    expect(MEMORY_MARKER).toBe('unwrapped-memory-2')
    expect(prompt).not.toContain(MEMORY_MARKER_V1)
  })

  it('is intro, rules, field guide and the JSON template, in that order', () => {
    const parts = prompt.split('\n\n')
    expect(parts[0]).toMatch(/^請幫我做「2026 年度 AI 記憶回顧/)
    expect(prompt.indexOf('【規則】')).toBeLessThan(prompt.indexOf('【欄位說明】'))
    expect(prompt.indexOf('【欄位說明】')).toBeLessThan(prompt.lastIndexOf('```json'))
    expect(prompt.trimEnd().endsWith('```')).toBe(true)
  })

  it('has a template that is itself valid JSON', () => {
    const template = /```json\n([\s\S]*?)\n```/.exec(prompt)?.[1]
    expect(template).toBeDefined()
    expect((): unknown => JSON.parse(template!)).not.toThrow()
  })

  it('an AI that echoes the template back gives nothing, not a fake year', () => {
    const r = parseMemoryReport(prompt, { fallbackName: 'AI', placeholders: memoryPlaceholders() })
    expect(r).toEqual({ ok: false, error: 'empty' })
  })
})

describe('memoryPlaceholders', () => {
  it('lists the nested template texts, not the marker', () => {
    const p = memoryPlaceholders()
    expect(p).not.toContain(MEMORY_MARKER)
    expect(p).toContain('年度稱號（14 字內）')
    expect(p).toContain('平常不太會主動說的實話（60 字內）')
    expect(p).toContain('話多或話少的例子（32 字內）')
  })

  it('a half-echoed answer keeps only what the AI filled in', () => {
    const template = JSON.parse(
      /```json\n([\s\S]*?)\n```/.exec(buildMemoryPrompt())![1]!,
    ) as Record<string, unknown>
    const answer = JSON.stringify({
      ...template,
      closing: {
        letter: '憋了一年的真心話 1：委屈崩潰／賣慘控訴（40 字內）',
        unasked: '真正想問的',
      },
    })
    const r = parseMemoryReport(answer, { fallbackName: 'AI', placeholders: memoryPlaceholders() })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.report.closing).toEqual({ letter: null, unasked: '真正想問的' })
    expect(r.report.portrait).toBeNull()
    expect(r.report.blindspot).toBeNull()
  })
})
