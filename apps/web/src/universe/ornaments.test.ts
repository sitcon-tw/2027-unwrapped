import { describe, expect, it } from 'vitest'

import { ORNAMENT_FADE_MS, OrnamentGate, ornamentTargets, segmentHitsBox } from './ornaments'

const column = { x: 100, y: 0, width: 200, height: 800 }

describe('segmentHitsBox', () => {
  it('finds a line crossing the column, and misses one beside it', () => {
    expect(segmentHitsBox(20, 50, 380, 60, column)).toBe(true)
    expect(segmentHitsBox(20, 50, 80, 700, column)).toBe(false)
    expect(segmentHitsBox(150, 10, 160, 20, column)).toBe(true)
  })
})

describe('ornamentTargets', () => {
  const geo = {
    stars: [
      { x: 50, y: 100, reach: 8 },
      { x: 60, y: 400, reach: 8 },
      { x: 200, y: 300, reach: 8 },
      { x: 350, y: 100, reach: 8 },
    ],
    lines: [
      [0, 1],
      [0, 3],
      [1, 2],
    ] as [number, number][],
    label: { x: 280, y: 500, width: 40, height: 16 },
  }

  it('hides marks in the column, lines that cross it or end at a hidden star, and the label', () => {
    const t = ornamentTargets(geo, [column])
    expect(t.stars).toEqual([1, 1, 0, 1])
    expect(t.lines).toEqual([1, 0, 0])
    expect(t.label).toBe(0)
  })

  it('keeps everything when nothing is in the way', () => {
    const t = ornamentTargets(geo, [])
    expect(t.stars).toEqual([1, 1, 1, 1])
    expect(t.lines).toEqual([1, 1, 1])
    expect(t.label).toBe(1)
  })

  it('also avoids quiet rects outside the column', () => {
    const t = ornamentTargets(geo, [{ x: 40, y: 90, width: 20, height: 20 }])
    expect(t.stars[0]).toBe(0)
  })
})

describe('OrnamentGate', () => {
  it('snaps first, then fades over ORNAMENT_FADE_MS', () => {
    const g = new OrnamentGate()
    expect(g.step({ stars: [1], lines: [], label: 1 }, 16).stars).toEqual([1])
    const half = g.step({ stars: [0], lines: [], label: 1 }, ORNAMENT_FADE_MS / 2)
    expect(half.stars[0]).toBeCloseTo(0.5, 9)
    expect(g.step({ stars: [0], lines: [], label: 1 }, ORNAMENT_FADE_MS).stars).toEqual([0])
    expect(g.step({ stars: [1], lines: [], label: 0 }, Infinity)).toEqual({
      stars: [1],
      lines: [],
      label: 0,
    })
  })
})
