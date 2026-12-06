import { describe, expect, it } from 'vitest'

import { splitKinetic, wordGroups } from './kinetic-text'

/** Units as word groups: the unit texts of each group. */
function grouped(text: string): string[][] {
  const out: string[][] = []
  for (const u of splitKinetic(text, 'grapheme')) (out[u.group] ??= []).push(u.text)
  return out
}

describe('splitKinetic', () => {
  it('splits lines on newlines', () => {
    expect(splitKinetic('one\ntwo', 'line')).toEqual([
      { text: 'one', line: 0, group: 0 },
      { text: 'two', line: 1, group: 1 },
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

  describe('word groups (D-16: lines break between words only)', () => {
    it('keeps a CJK word together while animating each character', () => {
      // 3.2 evidence broke 為什 / 麼.
      expect(grouped('你總是問為什麼，然後自己找到答案。')).toEqual([
        ['你'],
        ['總', '是'],
        ['問'],
        ['為', '什', '麼，'],
        ['然', '後'],
        ['自', '己'],
        ['找', '到'],
        ['答', '案。'],
      ])
    })

    it('never starts a group with closing punctuation or ends one with an opening bracket', () => {
      for (const text of [
        '那麼，就由你帶著問題來吧。',
        '「為什麼？」這是你最常說的話',
        '（好）—啊…哈',
        '答案是 42。',
      ]) {
        const groups = wordGroups(text)
        expect(groups.join('')).toBe(text)
        for (const g of groups) {
          expect(g).not.toMatch(/^[、。，：；！？）」』…,.:;!?)]/u)
          expect(g).not.toMatch(/[（「『(]$/u)
        }
      }
      expect(wordGroups('「為什麼？」這是你最常說的話').slice(0, 2)).toEqual([
        '「為什麼？」',
        '這是',
      ])
    })

    it('keeps Latin words and code tokens whole, with their trailing space', () => {
      expect(wordGroups('So long, and thanks for all the commits.')).toEqual([
        'So ',
        'long, ',
        'and ',
        'thanks ',
        'for ',
        'all ',
        'the ',
        'commits.',
      ])
      expect(wordGroups('用Claude Code跑 git commit -m 與 v1.2.3')).toEqual([
        '用',
        'Claude ',
        'Code',
        '跑 ',
        'git ',
        'commit ',
        '-m ',
        '與 ',
        'v1.2.3',
      ])
    })

    it('numbers groups across lines, and every unit belongs to one group in order', () => {
      const units = splitKinetic('為什麼\nSo long', 'grapheme')
      expect(units.map((u) => [u.text, u.line, u.group])).toEqual([
        ['為', 0, 0],
        ['什', 0, 0],
        ['麼', 0, 0],
        ['So ', 1, 1],
        ['long', 1, 2],
      ])
    })

    it('falls back to one unit per word group on long lines', () => {
      const text = '我們卻還沒來得及想清楚自己真正想問的是什麼答案變得前所未有地容易取得了吧'
      const units = splitKinetic(text, 'grapheme')
      expect(units.map((u) => u.text)).toEqual(wordGroups(text))
      expect(new Set(units.map((u) => u.group)).size).toBe(units.length)
    })
  })
})
