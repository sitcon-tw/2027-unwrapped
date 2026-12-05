// Persona axis positions: the optional scale transform (mbti.json `transform`).

import type { AgentModule } from '@unwrapped/codec'
import { describe, expect, it } from 'vitest'

import { axisPosition, transformed } from './act2'
import { personaAxes, type PersonaAxisRule } from './data'

/** An agent module with only the axis inputs set (axisPosition reads nothing else). */
const agent = (axes: Record<number, number>): AgentModule =>
  ({ 14: { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, ...axes } }) as unknown as AgentModule

const rule = (transform?: 'identity' | 'log10p1'): PersonaAxisRule => ({
  code: 'ENERGY',
  low: 'L',
  high: 'H',
  order: 1,
  scales: [{ raw: 'agent 14.0', lo: 9, hi: 999, weight: 1, ...(transform ? { transform } : {}) }],
  semantic: null,
  threshold: { value: 500 },
})

describe('scale transform', () => {
  it('log10p1 maps 1 + x logarithmically, identity and absent are linear', () => {
    expect(transformed(99, 'log10p1')).toBeCloseTo(2)
    expect(transformed(-5, 'log10p1')).toBe(0)
    expect(transformed(99, 'identity')).toBe(99)
    expect(transformed(99, undefined)).toBe(99)
  })

  it('log10p1 puts the geometric midpoint of 1 + lo and 1 + hi at 500', () => {
    // 1 + 9 = 10, 1 + 999 = 1000: midpoint 100, i.e. x = 99.
    expect(axisPosition(rule('log10p1'), agent({ 0: 99 }), undefined).position).toBe(500)
    expect(axisPosition(rule(), agent({ 0: 99 }), undefined).position).toBe(91)
    expect(axisPosition(rule('identity'), agent({ 0: 99 }), undefined).position).toBe(91)
  })

  it('still clips at both ends', () => {
    expect(axisPosition(rule('log10p1'), agent({ 0: 0 }), undefined).position).toBe(0)
    expect(axisPosition(rule('log10p1'), agent({ 0: 50_000 }), undefined).position).toBe(1000)
  })

  it('ENERGY uses log10p1 on both inputs; the other axes stay linear', () => {
    const byCode = Object.fromEntries(personaAxes.map((r) => [r.code, r]))
    expect(byCode.ENERGY!.scales.map((s) => s.transform)).toEqual(['log10p1', 'log10p1'])
    for (const code of ['DETAIL', 'TONE', 'PROCESS'])
      for (const s of byCode[code]!.scales) expect(s.transform).toBeUndefined()
  })

  it('ENERGY keeps resolution across its whole (log) range', () => {
    const energy = personaAxes.find((r) => r.code === 'ENERGY')!
    const [chars, perSession] = energy.scales
    const at = (c: number, tenths: number): number =>
      axisPosition(energy, agent({ 0: c, 1: tenths }), undefined).position
    const t = 2 * perSession!.lo
    // Geometric steps across the scale move the position by similar amounts: a log mapping.
    const lo = chars!.lo
    const hi = chars!.hi
    const mid = Math.sqrt((1 + lo) * (1 + hi)) - 1
    expect(at(lo, t)).toBeLessThan(at(mid, t))
    expect(at(mid, t)).toBeLessThan(at(hi, t))
    const low = at(mid, t) - at(lo, t)
    const high = at(hi, t) - at(mid, t)
    expect(Math.abs(low - high)).toBeLessThanOrEqual(2)
  })
})
