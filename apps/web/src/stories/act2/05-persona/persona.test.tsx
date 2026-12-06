import { cleanup } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { fixtureViewModel } from '@/routes/story/lab/fixtures'

import { axisFraction, personaValue } from './model'
import { personaLit } from './persona'

afterEach(cleanup)

describe('2.5 agent persona', () => {
  it('places dots by permille', () => {
    const p = personaValue(fixtureViewModel('full'))!
    const energy = p.axes[0]
    // The dot sits where the model put the axis (no constant pinned here, so recalibrating the
    // model's scales does not break this test); the full fixture is an H on ENERGY.
    expect(energy.axis).toBe('energy')
    expect(energy.letter).toBe('H')
    expect(axisFraction(energy)).toBeCloseTo(energy.position.permille / 1000)
    expect(axisFraction(energy)).toBeGreaterThan(0)
    expect(axisFraction(energy)).toBeLessThan(1)
  })

  it('flashes every particle once the code lands', () => {
    expect(personaLit(0, false)).toBeLessThan(1)
    expect(personaLit(1400, false)).toBe(1)
    expect(personaLit(9000, false)).toBeLessThan(1)
    expect(personaLit(0, true)).toBe(1)
  })
})

describe('2.5 your own numbers', () => {
  it('backs each axis with the number behind it', async () => {
    const { evidenceText, personaValue } = await import('./model')
    const p = personaValue(fixtureViewModel('full'))!
    expect(evidenceText(p, 'energy')).toMatch(/^每則平均 \d+ 字，每次對話 \d+ 則$/)
    expect(evidenceText(p, 'process')).toContain('plan mode')
    expect(evidenceText({ ...p, evidence: null }, 'tone')).toBeNull()
  })
})
