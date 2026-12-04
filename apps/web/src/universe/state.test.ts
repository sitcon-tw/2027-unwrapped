import { describe, expect, it } from 'vitest'

import { VI_RGB } from './colors'
import { createLayout } from './layout'
import { PRESETS } from './presets'
import { createRandom } from './random'
import { lerpState, MAX_NEBULAE, MAX_PLANETS, resolveScene } from './state'
import { SceneTween } from './tween'

describe('resolveScene', () => {
  it('pads every slot so any two scenes can be interpolated', () => {
    const c = resolveScene(PRESETS.C)
    expect(c.nebulae).toHaveLength(MAX_NEBULAE)
    expect(c.planets).toHaveLength(MAX_PLANETS)
    expect(c.planets.every((p) => p.radius === 0)).toBe(true)
    expect(c.palette.accent).toEqual(VI_RGB.signal)
  })

  it('centres orbits on the black hole, else the first planet', () => {
    expect(resolveScene(PRESETS.C).orbitCenter).toEqual(PRESETS.C.blackHole.center)
    expect(resolveScene(PRESETS.B).orbitCenter).toEqual(PRESETS.B.planets[0]!.center)
  })

  it('clamps hostile values', () => {
    const s = resolveScene({
      ...PRESETS.A,
      camera: { center: { x: Number.NaN, y: 0 }, zoom: -3, rotation: 0 },
      orbits: { count: 99, tilt: 200 },
      particles: -5,
    })
    expect(s.camera.x).toBe(0)
    expect(s.camera.zoom).toBeGreaterThan(0)
    expect(s.orbitCount).toBe(6)
    expect(s.particles).toBe(0)
  })
})

describe('lerpState', () => {
  const a = resolveScene(PRESETS.A)
  const c = resolveScene(PRESETS.C)

  it('returns the endpoints at 0 and 1', () => {
    expect(lerpState(a, c, 0)).toBe(a)
    expect(lerpState(a, c, 1)).toBe(c)
  })

  it('grows a black hole in place rather than from the origin', () => {
    const mid = lerpState(a, c, 0.5)
    expect(mid.blackHole.x).toBe(c.blackHole.x)
    expect(mid.blackHole.y).toBe(c.blackHole.y)
    expect(mid.blackHole.radius).toBeCloseTo(c.blackHole.radius / 2)
  })

  it('shrinks a planet in place', () => {
    const mid = lerpState(a, c, 0.5)
    expect(mid.planets[0]!.x).toBe(a.planets[0]!.x)
    expect(mid.planets[0]!.radius).toBeCloseTo(a.planets[0]!.radius / 2)
  })

  it('interpolates zoom in log space', () => {
    const far = resolveScene({ ...PRESETS.A, camera: { ...PRESETS.A.camera, zoom: 1 } })
    const near = resolveScene({ ...PRESETS.A, camera: { ...PRESETS.A.camera, zoom: 4 } })
    expect(lerpState(far, near, 0.5).camera.zoom).toBeCloseTo(2)
  })

  it('takes the short way round for camera roll', () => {
    const r1 = resolveScene({ ...PRESETS.A, camera: { ...PRESETS.A.camera, rotation: 170 } })
    const r2 = resolveScene({ ...PRESETS.A, camera: { ...PRESETS.A.camera, rotation: -170 } })
    const mid = lerpState(r1, r2, 0.5).camera.rotation
    expect(Math.abs(Math.cos(mid) - -1)).toBeLessThan(1e-9)
  })
})

describe('SceneTween', () => {
  it('lasts the requested duration with the motion-token ease', () => {
    const tween = new SceneTween(resolveScene(PRESETS.A))
    tween.to(PRESETS.C, 900, 0)
    expect(tween.done(899)).toBe(false)
    expect(tween.done(900)).toBe(true)
    // ease.move is symmetric: halfway in time is halfway in value.
    expect(tween.at(450).blackHole.radius).toBeCloseTo(PRESETS.C.blackHole.radius / 2, 2)
  })

  it('continues from the on-screen state when retargeted mid-flight', () => {
    const tween = new SceneTween(resolveScene(PRESETS.A))
    tween.to(PRESETS.C, 900, 0)
    const before = tween.at(300)
    tween.to(PRESETS.B, 900, 300)
    const after = tween.at(300)
    expect(after.camera).toEqual(before.camera)
    expect(after.blackHole.radius).toBeCloseTo(before.blackHole.radius)
    expect(after.nebulae[0]!.x).toBeCloseTo(before.nebulae[0]!.x)
    // ... and the next frame moves only a little.
    const next = tween.at(316)
    expect(Math.abs(next.blackHole.radius - after.blackHole.radius)).toBeLessThan(0.01)
  })

  it('jumps when duration is 0', () => {
    const tween = new SceneTween(resolveScene(PRESETS.A))
    tween.to(PRESETS.C, 0, 10)
    expect(tween.at(10).blackHole.radius).toBe(PRESETS.C.blackHole.radius)
  })
})

describe('seeding', () => {
  it('gives the same layout for the same seed', () => {
    const a = createLayout(1234)
    const b = createLayout(1234)
    expect(a.stars).toEqual(b.stars)
    expect(a.lines).toEqual(b.lines)
    expect(Array.from(a.particles.slice(0, 400))).toEqual(Array.from(b.particles.slice(0, 400)))
    expect(a.noiseOffset).toEqual(b.noiseOffset)
  })

  it('gives a different layout for a different seed', () => {
    expect(createLayout(1234).stars).not.toEqual(createLayout(1235).stars)
  })

  it('has a uniform-ish PRNG', () => {
    const rand = createRandom(7)
    let sum = 0
    for (let i = 0; i < 10000; i++) sum += rand()
    expect(sum / 10000).toBeGreaterThan(0.48)
    expect(sum / 10000).toBeLessThan(0.52)
  })
})
