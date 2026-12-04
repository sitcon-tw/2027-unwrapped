import { afterEach, describe, expect, it, vi } from 'vitest'

import { ensureFonts, FONT_FAMILIES } from './fonts'

describe('ensureFonts', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('loads every weight × family for the given text', async () => {
    const load = vi.fn<(font: string, text?: string) => Promise<FontFace[]>>(() =>
      Promise.resolve([{} as FontFace]),
    )
    Object.defineProperty(document, 'fonts', { value: { load }, configurable: true })

    const faces = await ensureFonts('2027', [700, 900])

    expect(load).toHaveBeenCalledTimes(2 * FONT_FAMILIES.length)
    expect(load).toHaveBeenCalledWith('900 1em "Noto Sans TC Variable"', '2027')
    expect(faces).toHaveLength(4)
  })

  it('never rejects when a face fails', async () => {
    const load = vi.fn(() => Promise.reject(new Error('offline')))
    Object.defineProperty(document, 'fonts', { value: { load }, configurable: true })

    await expect(ensureFonts('x', [400])).resolves.toEqual([])
  })
})
