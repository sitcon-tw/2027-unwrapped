import { describe, expect, it } from 'vitest'

import { PRESETS } from './presets'
import { bodyRectIn } from './renderer'
import { resolveScene } from './state'

const base = PRESETS.A

describe('bodyRectIn', () => {
  it('centres a planet at the look-at point and sizes it by zoom × half the short side', () => {
    const state = resolveScene({
      ...base,
      camera: { center: { x: 0, y: 0 }, zoom: 1, rotation: 0 },
      focus: { target: 'overview' },
      planets: [{ center: { x: 0, y: 0 }, radius: 0.5, halftone: 0.5, color: 'orbit' }],
    })
    // 390×844: half the short side is 195 px, so r = 0.5 × 195.
    expect(bodyRectIn(state, { kind: 'planet', index: 0 }, 390, 844)).toEqual({
      x: 195 - 97.5,
      y: 422 - 97.5,
      width: 195,
      height: 195,
    })
  })

  it('puts y-up world coordinates top-down on screen', () => {
    const state = resolveScene({
      ...base,
      camera: { center: { x: 0, y: 0 }, zoom: 2, rotation: 0 },
      focus: { target: 'overview' },
      planets: [{ center: { x: 0.5, y: 1 }, radius: 0.1, halftone: 0.5, color: 'orbit' }],
    })
    const rect = bodyRectIn(state, { kind: 'planet', index: 0 }, 400, 800)!
    const cx = rect.x + rect.width / 2
    const cy = rect.y + rect.height / 2
    expect(cx).toBeCloseTo(200 + 0.5 * 2 * 200)
    expect(cy).toBeCloseTo(400 - 1 * 2 * 200)
    expect(rect.width).toBeCloseTo(2 * 0.1 * 2 * 200)
  })

  it('follows the focus framing', () => {
    const state = resolveScene({
      ...base,
      camera: { center: { x: 0, y: 0 }, zoom: 1, rotation: 0 },
      focus: { target: 'planet', index: 1 },
      planets: [
        { center: { x: -1, y: 0 }, radius: 0.3, halftone: 0.5, color: 'orbit' },
        { center: { x: 1, y: 1 }, radius: 0.25, halftone: 0.5, color: 'orbit' },
      ],
    })
    const rect = bodyRectIn(state, { kind: 'planet', index: 1 }, 390, 844)!
    expect(rect.x + rect.width / 2).toBeCloseTo(195)
    expect(rect.y + rect.height / 2).toBeCloseTo(422)
    // Focus zoom 0.5 / r: the focused planet's radius reads as a quarter of the short side.
    expect(rect.width).toBeCloseTo(195)
  })

  it('is null for empty slots and a missing black hole', () => {
    const state = resolveScene({ ...base, blackHole: { center: { x: 0, y: 0 }, radius: 0 } })
    expect(bodyRectIn(state, { kind: 'planet', index: 3 }, 390, 844)).toBeNull()
    expect(bodyRectIn(state, { kind: 'blackHole' }, 390, 844)).toBeNull()
  })
})
