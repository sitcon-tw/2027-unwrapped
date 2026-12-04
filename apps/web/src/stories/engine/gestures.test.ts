import { describe, expect, it } from 'vitest'

import {
  dismissScale,
  gesture,
  isTextEntry,
  lockAxis,
  type PointerSample,
  pushSample,
  releaseVelocity,
  shouldDismiss,
  swipeOutcome,
  tapZone,
  VELOCITY_WINDOW_MS,
} from './gestures'

const W = 390
const H = 844

describe('tapZone', () => {
  it('sends the left third back and the rest forward', () => {
    expect(tapZone(10 + 30, 400, W, H)).toBe('back')
    expect(tapZone(W / 3 + 1, 400, W, H)).toBe('forward')
    expect(tapZone(W - 30, 400, W, H)).toBe('forward')
  })

  it('reserves 80px at the top and bottom for the chrome', () => {
    expect(tapZone(W / 2, 79, W, H)).toBe('chrome')
    expect(tapZone(W / 2, H - 79, W, H)).toBe('chrome')
    expect(tapZone(W / 2, 81, W, H)).toBe('forward')
  })
})

describe('lockAxis', () => {
  it('waits for the slop radius', () => {
    expect(lockAxis(3, 4, 200, W)).toBeNull()
  })

  it('locks down-drags to dismiss and up-drags to nothing', () => {
    expect(lockAxis(2, 30, 200, W)).toBe('dismiss')
    expect(lockAxis(2, -30, 200, W)).toBe('ignored')
  })

  it('ignores horizontal swipes that start within 20px of an edge', () => {
    expect(lockAxis(40, 2, 10, W)).toBe('ignored')
    expect(lockAxis(-40, 2, W - 10, W)).toBe('ignored')
    expect(lockAxis(40, 2, gesture.edgePx + 1, W)).toBe('swipe')
  })
})

describe('release outcomes', () => {
  it('closes past 120px or on a fast flick', () => {
    expect(shouldDismiss(121, 0)).toBe(true)
    expect(shouldDismiss(60, 0.1)).toBe(false)
    expect(shouldDismiss(40, 1.2)).toBe(true)
  })

  it('switches acts past a quarter width or on a flick', () => {
    expect(swipeOutcome(-W / 3, 0, W)).toBe(1)
    expect(swipeOutcome(W / 3, 0, W)).toBe(-1)
    expect(swipeOutcome(-30, 0.1, W)).toBe(0)
    expect(swipeOutcome(-30, -0.9, W)).toBe(1)
  })

  it('shrinks the player to 0.92 over a full screen of drag', () => {
    expect(dismissScale(0, H, 0.92)).toBe(1)
    expect(dismissScale(H, H, 0.92)).toBeCloseTo(0.92)
  })
})

describe('isTextEntry', () => {
  it('treats text inputs as text entry, buttons and radios not', () => {
    const text = document.createElement('input')
    const radio = document.createElement('input')
    radio.type = 'radio'
    expect(isTextEntry(text)).toBe(true)
    expect(isTextEntry(radio)).toBe(false)
    expect(isTextEntry(document.createElement('textarea'))).toBe(true)
    expect(isTextEntry(document.createElement('button'))).toBe(false)
  })
})

/** A drag from y0 to y1 over `ms`, one sample per 16ms frame, starting at t0. */
function drag(samples: PointerSample[], y0: number, y1: number, ms: number, t0 = 0): number {
  const frames = Math.max(1, Math.round(ms / 16))
  for (let i = 0; i <= frames; i++) {
    pushSample(samples, { x: 200, y: y0 + ((y1 - y0) * i) / frames, t: t0 + (ms * i) / frames })
  }
  return t0 + ms
}

describe('releaseVelocity', () => {
  it('reads a genuine flick as fast, and it closes', () => {
    const samples: PointerSample[] = []
    const end = drag(samples, 300, 380, 80) // 1px/ms
    const { vy } = releaseVelocity(samples, end + 8)
    expect(vy).toBeGreaterThan(gesture.flickVelocity)
    expect(shouldDismiss(80, vy)).toBe(true)
  })

  it('treats a fast drag, a hold, then a release under 120px as still: springs back', () => {
    const samples: PointerSample[] = []
    const end = drag(samples, 300, 400, 80) // fast: 1.25px/ms
    // The finger rests; no move events while it is still.
    const up = end + VELOCITY_WINDOW_MS + 150
    const { vx, vy } = releaseVelocity(samples, up)
    expect(vy).toBe(0)
    expect(vx).toBe(0)
    expect(shouldDismiss(100, vy)).toBe(false)
  })

  it('ignores the fast start of a drag that ended slowly', () => {
    const samples: PointerSample[] = []
    let t = drag(samples, 300, 380, 60) // fast start
    t = drag(samples, 380, 390, 400, t) // then 0.025px/ms for 400ms
    const { vy } = releaseVelocity(samples, t + 5)
    expect(vy).toBeLessThan(0.05)
    expect(shouldDismiss(90, vy)).toBe(false)
  })

  it('applies the same rule to the horizontal act swipe', () => {
    const fast: PointerSample[] = []
    for (let i = 0; i <= 5; i++) pushSample(fast, { x: 300 - i * 16, y: 400, t: i * 16 })
    expect(swipeOutcome(-80, releaseVelocity(fast, 85).vx, 390)).toBe(1)
    // Same movement, then held still before letting go: no act change under a quarter width.
    expect(swipeOutcome(-80, releaseVelocity(fast, 80 + 300).vx, 390)).toBe(0)
  })

  it('keeps only recent samples', () => {
    const samples: PointerSample[] = []
    drag(samples, 0, 1000, 1000)
    expect(samples[samples.length - 1]!.t - samples[1]!.t).toBeLessThanOrEqual(VELOCITY_WINDOW_MS)
    expect(releaseVelocity([], 10)).toEqual({ vx: 0, vy: 0 })
  })
})
