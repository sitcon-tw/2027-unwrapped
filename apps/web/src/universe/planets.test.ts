import { describe, expect, it } from 'vitest'

import { PRESETS } from './presets'
import { FIELD_FS } from './shaders'
import { FOCUS_DIM, MAX_PLANETS, planetSlotsInUse, resolveScene } from './state'

const planet = (x: number, radius: number) => ({
  center: { x, y: 0 },
  radius,
  halftone: 0.5,
  color: 'orbit' as const,
})

describe('planet slots', () => {
  it('has ten slots (1.3 planets, 1.7 stars), and the field shader arrays match', () => {
    expect(MAX_PLANETS).toBe(10)
    expect(FIELD_FS).toContain(`uPlanet[${MAX_PLANETS}]`)
    expect(FIELD_FS).toContain(`uPlanetCol[${MAX_PLANETS}]`)
    expect(FIELD_FS).toContain(`uPlanetEmph[${MAX_PLANETS}]`)
    expect(FIELD_FS).toContain(`i < ${MAX_PLANETS}`)
  })

  it('draws all ten bodies a scene gives', () => {
    const s = resolveScene({
      ...PRESETS.A,
      planets: Array.from({ length: 10 }, (_, i) => planet(i * 0.2, 0.1)),
    })
    expect(s.planets.filter((p) => p.radius > 0)).toHaveLength(10)
  })

  it('stops the shader loop after the last planet (cost tracks real planets)', () => {
    expect(planetSlotsInUse(resolveScene({ ...PRESETS.C, planets: [] }))).toBe(0)
    expect(planetSlotsInUse(resolveScene(PRESETS.A))).toBe(1)
    const sparse = resolveScene({
      ...PRESETS.A,
      planets: [planet(0, 0.3), planet(1, 0), planet(-1, 0.2)],
    })
    // A planet still growing from zero mid-tween keeps its slot.
    expect(planetSlotsInUse(sparse)).toBe(3)
  })

  it('dims planets out of focus to 60% (storyboard 1.3)', () => {
    expect(FOCUS_DIM).toBe(0.6)
    const s = resolveScene({
      ...PRESETS.A,
      focus: { target: 'planet', index: 0 },
      planets: [planet(0, 0.3), planet(1, 0.2), planet(-1, 0.1)],
    })
    expect(s.planets.slice(0, 3).map((p) => p.emphasis)).toEqual([1, 0.6, 0.6])
  })
})
