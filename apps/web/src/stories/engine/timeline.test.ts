import { describe, expect, it } from 'vitest'

import { interactiveTimeline, progressWindow, timelineAt } from './timeline'

describe('timelineAt', () => {
  it('runs a timed story 0 → 1 and completes at its duration', () => {
    const spec = { kind: 'timed', durationMs: 8000 } as const
    expect(timelineAt(spec, 0)).toEqual({ progress: 0, complete: false })
    expect(timelineAt(spec, 4000).progress).toBeCloseTo(0.5)
    expect(timelineAt(spec, 8000)).toEqual({ progress: 1, complete: true })
    expect(timelineAt(spec, 9000).progress).toBe(1)
  })

  it('holds an interactive story at the split until it is answered', () => {
    const spec = { kind: 'interactive' } as const
    const { split, introMs, revealMs } = interactiveTimeline
    expect(timelineAt(spec, introMs / 2).progress).toBeCloseTo(split / 2)
    expect(timelineAt(spec, 60_000)).toEqual({ progress: split, complete: false })
    expect(timelineAt(spec, 60_000 + revealMs / 2, 60_000).progress).toBeCloseTo(
      split + (1 - split) / 2,
    )
    expect(timelineAt(spec, 60_000 + revealMs, 60_000).complete).toBe(true)
  })

  it('reveals for the hold plus about 4 seconds', () => {
    expect(interactiveTimeline.revealMs).toBe(400 + 4000)
  })
})

describe('progressWindow', () => {
  it('maps milliseconds onto a timed story', () => {
    expect(progressWindow({ kind: 'timed', durationMs: 1000 }, 120, 480)).toEqual([0.12, 0.6])
  })

  it('maps main and reveal phases onto their halves of an interactive story', () => {
    const spec = { kind: 'interactive' } as const
    const [a, b] = progressWindow(spec, 0, interactiveTimeline.introMs)
    expect([a, b]).toEqual([0, interactiveTimeline.split])
    const [c, d] = progressWindow(spec, 0, interactiveTimeline.revealMs, 'reveal')
    expect([c, d]).toEqual([interactiveTimeline.split, 1])
  })
})
