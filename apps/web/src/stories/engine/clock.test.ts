import { describe, expect, it } from 'vitest'

import { MAX_FRAME_MS, StoryClock } from './clock'

function harness(durationMs = 6000) {
  const values: number[] = []
  let completes = 0
  const clock = new StoryClock({
    progress: (v) => values.push(v),
    complete: () => completes++,
  })
  clock.load({ kind: 'timed', durationMs })
  return {
    clock,
    values,
    completes: () => completes,
    last: () => values[values.length - 1] ?? 0,
  }
}

/** Feed frames at `hz` from `start` for `ms`; returns the time reached. */
function run(clock: StoryClock, hz: number, ms: number, start = 0): number {
  const step = 1000 / hz
  let t = start
  for (; t <= start + ms; t += step) clock.tick(t)
  return t
}

describe('StoryClock', () => {
  it.each([60, 120, 144])('plays a 6s story in 6s at %iHz', (hz) => {
    const h = harness(6000)
    run(h.clock, hz, 5990)
    expect(h.completes()).toBe(0)
    expect(h.last()).toBeGreaterThan(0.99)
    run(h.clock, hz, 30, 5990)
    expect(h.completes()).toBe(1)
    expect(h.last()).toBe(1)
  })

  it('caps one frame at 100ms, so a long stall never skips a story', () => {
    const h = harness(6000)
    h.clock.tick(0)
    h.clock.tick(30_000)
    expect(h.clock.elapsedMs).toBe(MAX_FRAME_MS)
    expect(h.completes()).toBe(0)
  })

  it('does not advance across 30s in the background', () => {
    const h = harness(6000)
    const t = run(h.clock, 60, 2000)
    const before = h.clock.elapsedMs
    h.clock.pause('hidden')
    // Some browsers still fire a few frames; none of them count.
    h.clock.tick(t + 10_000)
    h.clock.tick(t + 30_000)
    h.clock.resume('hidden')
    h.clock.tick(t + 30_016)
    expect(h.clock.elapsedMs).toBe(before)
    h.clock.tick(t + 30_032)
    expect(h.clock.elapsedMs).toBeCloseTo(before + 16)
    expect(h.completes()).toBe(0)
  })

  it('keeps progress still while paused', () => {
    const h = harness(6000)
    const t = run(h.clock, 120, 1500)
    const held = h.last()
    h.clock.pause('user')
    run(h.clock, 120, 3000, t)
    expect(h.last()).toBe(held)
    h.clock.pause('hold')
    h.clock.resume('user')
    run(h.clock, 120, 500, t + 3000)
    expect(h.last()).toBe(held)
    h.clock.resume('hold')
    run(h.clock, 120, 500, t + 3500)
    expect(h.last()).toBeGreaterThan(held)
  })

  it('waits for an interactive answer, then plays the reveal', () => {
    const h = harness()
    h.clock.load({ kind: 'interactive' })
    const t = run(h.clock, 60, 20_000)
    expect(h.completes()).toBe(0)
    expect(h.clock.waitingForAnswer).toBe(true)
    h.clock.markInteractiveDone()
    run(h.clock, 60, 4500, t)
    expect(h.completes()).toBe(1)
  })

  it('completes once per load', () => {
    const h = harness(100)
    run(h.clock, 60, 1000)
    expect(h.completes()).toBe(1)
    h.clock.restart()
    run(h.clock, 60, 1000, 2000)
    expect(h.completes()).toBe(2)
  })
})
