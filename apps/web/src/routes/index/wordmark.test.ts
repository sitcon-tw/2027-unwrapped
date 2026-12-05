import { describe, expect, it } from 'vitest'

import { fitSize, WORDMARK_SIZES } from './wordmark'

// "Unwrapped" measures 504px at text-6xl (V1 report §0).
const AT_6XL = 504
/** Column width on a phone: viewport minus px-safe-7 on both sides (28px each). */
const column = (viewport: number) => Math.min(viewport, 448) - 56

describe('F1 wordmark fit (V1-2)', () => {
  it.each([375, 393, 430])('fits the column at %ipx', (vw) => {
    const i = fitSize(AT_6XL, 0, column(vw))
    const width = (AT_6XL * WORDMARK_SIZES[i]!.rem) / WORDMARK_SIZES[0].rem
    expect(width).toBeLessThanOrEqual(column(vw))
  })

  it('takes the largest size that fits, and grows back when there is room', () => {
    expect(WORDMARK_SIZES[fitSize(AT_6XL, 0, column(375))]!.cls).toBe('text-4xl')
    expect(WORDMARK_SIZES[fitSize(AT_6XL, 0, column(430))]!.cls).toBe('text-5xl')
    // Measured at text-4xl (275px), a desktop column takes text-6xl again.
    expect(fitSize(275, 2, 600)).toBe(0)
  })

  it('falls back to the smallest size when nothing fits', () => {
    expect(fitSize(AT_6XL, 0, 10)).toBe(WORDMARK_SIZES.length - 1)
  })
})
