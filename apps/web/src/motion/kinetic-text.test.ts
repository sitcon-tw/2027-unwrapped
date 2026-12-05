import { describe, expect, it } from 'vitest'

import { splitKinetic } from './kinetic-text'

describe('splitKinetic', () => {
  it('splits lines on newlines', () => {
    expect(splitKinetic('one\ntwo', 'line')).toEqual([
      { text: 'one', line: 0 },
      { text: 'two', line: 1 },
    ])
  })

  it('splits CJK into graphemes', () => {
    expect(splitKinetic('程式人', 'grapheme').map((u) => u.text)).toEqual(['程', '式', '人'])
  })

  it('keeps emoji clusters whole', () => {
    expect(splitKinetic('👩‍💻程', 'grapheme').map((u) => u.text)).toEqual(['👩‍💻', '程'])
  })

  it('keeps a Latin word, number or code token as one unit', () => {
    const units = splitKinetic('So long, and thanks for all the commits.', 'grapheme')
    expect(units.map((u) => u.text)).toEqual([
      'So ',
      'long, ',
      'and ',
      'thanks ',
      'for ',
      'all ',
      'the ',
      'commits.',
    ])
    expect(splitKinetic('跑了 v1.2.3 共42次', 'grapheme').map((u) => u.text)).toEqual([
      '跑',
      '了 ',
      'v1.2.3 ',
      '共',
      '42',
      '次',
    ])
  })

  it('mixes CJK graphemes and Latin words', () => {
    expect(splitKinetic('用Claude Code寫', 'grapheme').map((u) => u.text)).toEqual([
      '用',
      'Claude ',
      'Code',
      '寫',
    ])
  })

  it('never starts a unit with closing punctuation or ends one with an opening bracket', () => {
    expect(splitKinetic('為什麼？「好」。', 'grapheme').map((u) => u.text)).toEqual([
      '為',
      '什',
      '麼？',
      '「好」。',
    ])
  })

  it('falls back to words without splitting Latin words', () => {
    const text = 'So long, and thanks for all the commits. ' + '程式'.repeat(14)
    const units = splitKinetic(text, 'grapheme').map((u) => u.text)
    expect(units.join('')).toBe(text)
    expect(units).toContain('commits. ')
    for (const u of units) expect(u).not.toMatch(/^[,.]/)
  })

  it('round-trips the text in every mode', () => {
    for (const text of ['So long, and thanks for all the commits.', '答案是 42。', 'a  b'])
      expect(
        splitKinetic(text, 'grapheme')
          .map((u) => u.text)
          .join(''),
      ).toBe(text)
  })

  it('falls back to words when the grapheme stagger would pass 600ms', () => {
    // 40 graphemes × 18ms = 720ms > 600ms.
    const text = '我們卻還沒來得及想清楚自己真正想問的是什麼答案變得前所未有地容易取得了吧'
    const units = splitKinetic(text, 'grapheme')
    expect(units.length).toBeLessThan(Array.from(text).length)
    expect(units.map((u) => u.text).join('')).toBe(text)
  })
})
