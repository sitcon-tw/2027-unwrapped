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
    expect(splitKinetic('👩‍💻!', 'grapheme').map((u) => u.text)).toEqual(['👩‍💻', '!'])
  })

  it('falls back to words when the grapheme stagger would pass 600ms', () => {
    // 40 graphemes × 18ms = 720ms > 600ms.
    const text = '我們卻還沒來得及想清楚自己真正想問的是什麼答案變得前所未有地容易取得了吧'
    const units = splitKinetic(text, 'grapheme')
    expect(units.length).toBeLessThan(Array.from(text).length)
    expect(units.map((u) => u.text).join('')).toBe(text)
  })
})
