import { describe, expect, it } from 'vitest'

import { summarize } from './measure'
import { QualityGovernor, QUALITY_TIERS, QUALITY_WINDOW } from './quality'

describe('QualityGovernor', () => {
  it('keeps full quality when the first 60 frames average under 20ms', () => {
    const g = new QualityGovernor()
    for (let i = 0; i < QUALITY_WINDOW * 3; i++) g.sample(16.7)
    expect(g.tier).toBe(0)
  })

  it('drops one tier when the first 60 frames average over 20ms', () => {
    const g = new QualityGovernor()
    let changed = false
    for (let i = 0; i < QUALITY_WINDOW; i++) changed = g.sample(25) || changed
    expect(changed).toBe(true)
    expect(g.tier).toBe(1)
    expect(g.current.cellsAcross).toBeLessThan(QUALITY_TIERS[0]!.cellsAcross)
    expect(g.current.particleCap).toBe(QUALITY_TIERS[0]!.particleCap / 2)
  })

  it('decides early when the window is already over budget', () => {
    const g = new QualityGovernor()
    // 200ms frames: 60 x 20ms is spent by the seventh.
    for (let i = 0; i < 3; i++) expect(g.sample(200)).toBe(false)
    expect(g.tier).toBe(0)
    for (let i = 0; i < 4; i++) g.sample(200)
    expect(g.tier).toBe(1)
  })

  it('stops measuring once a window is within budget', () => {
    const g = new QualityGovernor()
    for (let i = 0; i < QUALITY_WINDOW; i++) g.sample(25)
    for (let i = 0; i < QUALITY_WINDOW; i++) g.sample(16)
    for (let i = 0; i < QUALITY_WINDOW * 2; i++) g.sample(40)
    expect(g.tier).toBe(1)
  })

  it('ignores stalls such as a hidden tab', () => {
    const g = new QualityGovernor()
    for (let i = 0; i < QUALITY_WINDOW; i++) g.sample(i === 10 ? 5000 : 16)
    expect(g.tier).toBe(0)
  })

  it('never goes below the last tier', () => {
    const g = new QualityGovernor()
    for (let i = 0; i < QUALITY_WINDOW * 10; i++) g.sample(50)
    expect(g.tier).toBe(QUALITY_TIERS.length - 1)
  })
})

describe('summarize', () => {
  it('reports mean frame time and dropped frames', () => {
    const r = summarize([16.7, 16.7, 16.7, 40, 16.7], 107)
    expect(r.frames).toBe(5)
    expect(r.dropped).toBe(1)
    expect(r.meanMs).toBeCloseTo(21.36, 1)
  })
})
