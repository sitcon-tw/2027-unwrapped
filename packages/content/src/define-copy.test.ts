import { describe, expect, it, vi } from 'vitest'

describe('graphemeLength', () => {
  it('counts grapheme clusters, as a fresh Segmenter does', async () => {
    const { graphemeLength } = await import('./define-copy')
    const reference = new Intl.Segmenter('zh-Hant-TW', { granularity: 'grapheme' })
    for (const text of ['', 'Unwrapped', '生命、宇宙及萬事萬物', '👩‍💻 寫 code', 'é', '🇹🇼🏳️‍🌈']) {
      expect(graphemeLength(text)).toBe([...reference.segment(text)].length)
    }
    expect(graphemeLength('👩‍💻')).toBe(1)
  })

  it('makes no Segmenter until a length is asked for (P3: boot cost)', async () => {
    vi.resetModules()
    const spy = vi.spyOn(Intl, 'Segmenter')
    const mod = await import('./define-copy')
    mod.defineCopy({ a: { text: 'x', max: 1 } })
    expect(spy).not.toHaveBeenCalled()
    expect(mod.graphemeLength('ab')).toBe(2)
    expect(mod.graphemeLength('abc')).toBe(3)
    expect(spy).toHaveBeenCalledOnce()
    spy.mockRestore()
  })
})
