import type { UniverseScene } from '@unwrapped/model'
import { describe, expect, it } from 'vitest'

import { PRESETS } from './presets'
import { FOCUS_DIM, lerpState, orbitRadius, resolveScene } from './state'
import { SceneTween } from './tween'

const base: UniverseScene = {
  ...PRESETS.A,
  camera: { center: { x: 0, y: 0 }, zoom: 1, rotation: 0 },
  planets: [
    { center: { x: 0.5, y: -0.2 }, radius: 0.25, halftone: 0.5, color: 'celestial' },
    { center: { x: -0.6, y: 0.4 }, radius: 0.1, halftone: 0.5, color: 'lavender' },
  ],
  blackHole: { center: { x: 0.2, y: 0.9 }, radius: 0.17 },
  orbits: { count: 3, tilt: 30 },
  focus: undefined,
  litRatio: undefined,
  vortexSpeed: undefined,
}

describe('scene field defaults', () => {
  it('lights every particle, swirls at 1 and frames the overview', () => {
    const s = resolveScene(base)
    expect(s.litRatio).toBe(1)
    expect(s.vortexSpeed).toBe(1)
    expect(s.camera).toMatchObject({ x: 0, y: 0, zoom: 1 })
    expect(s.planets.every((p) => p.emphasis === 1)).toBe(true)
  })

  it('clamps litRatio and vortexSpeed', () => {
    const s = resolveScene({ ...base, litRatio: 3, vortexSpeed: -2 })
    expect(s.litRatio).toBe(1)
    expect(s.vortexSpeed).toBe(0)
    expect(resolveScene({ ...base, litRatio: Number.NaN }).litRatio).toBe(1)
  })
})

describe('focus', () => {
  it('frames a planet and dims the others to 40%', () => {
    const s = resolveScene({ ...base, focus: { target: 'planet', index: 1 } })
    expect(s.camera.x).toBeCloseTo(-0.6)
    expect(s.camera.y).toBeCloseTo(0.4)
    expect(s.camera.zoom).toBeCloseTo(0.5 / 0.1)
    expect(s.planets[1]!.emphasis).toBe(1)
    expect(s.planets[0]!.emphasis).toBe(FOCUS_DIM)
  })

  it('frames the black hole, with camera.center as an offset and zoom as a multiplier', () => {
    const s = resolveScene({
      ...base,
      focus: { target: 'blackHole' },
      camera: { center: { x: 0.1, y: -0.3 }, zoom: 2, rotation: 0 },
    })
    expect(s.camera.x).toBeCloseTo(0.3)
    expect(s.camera.y).toBeCloseTo(0.6)
    expect(s.camera.zoom).toBeCloseTo(2 * (0.34 / 0.17))
  })

  it('frames the whole orbit system', () => {
    const s = resolveScene({ ...base, focus: { target: 'orbits' } })
    expect(s.camera.x).toBeCloseTo(0.2)
    const outer = orbitRadius(s, 2)
    expect(s.camera.zoom).toBeCloseTo(0.9 / outer)
  })

  it('falls back to the overview when the focused body is missing', () => {
    const noHole = { ...base, blackHole: { center: { x: 0, y: 0 }, radius: 0 } }
    expect(resolveScene({ ...noHole, focus: { target: 'blackHole' } }).camera.zoom).toBe(1)
    expect(resolveScene({ ...base, focus: { target: 'planet', index: 3 } }).camera.zoom).toBe(1)
  })

  it('keeps the A/B/C card compositions framed as before', () => {
    for (const id of ['A', 'B', 'C'] as const) {
      const cam = resolveScene(PRESETS[id]).camera
      expect(Math.abs(cam.x)).toBeLessThan(0.02)
      expect(Math.abs(cam.y)).toBeLessThan(0.02)
      expect(cam.zoom).toBeCloseTo(1, 1)
    }
  })
})

describe('tweening the new fields', () => {
  it('tweens litRatio smoothly from 0 to 1', () => {
    const tween = new SceneTween(resolveScene({ ...base, litRatio: 0 }))
    tween.to({ ...base, litRatio: 1 }, 900, 0)
    const samples = [0, 225, 450, 675, 900].map((t) => tween.at(t).litRatio)
    expect(samples[0]).toBe(0)
    expect(samples[2]).toBeCloseTo(0.5, 2)
    expect(samples[4]).toBe(1)
    for (let i = 1; i < samples.length; i++)
      expect(samples[i]!).toBeGreaterThanOrEqual(samples[i - 1]!)
  })

  it('drives litRatio per frame with duration 0', () => {
    const tween = new SceneTween(resolveScene(base))
    for (const [t, ratio] of [
      [0, 0.15],
      [16, 0.2],
      [33, 0.27],
    ] as const) {
      tween.to({ ...base, litRatio: ratio }, 0, t)
      expect(tween.at(t).litRatio).toBe(ratio)
    }
  })

  it('tweens vortexSpeed and focus emphasis', () => {
    const a = resolveScene({ ...base, vortexSpeed: 0 })
    const b = resolveScene({ ...base, vortexSpeed: 2, focus: { target: 'planet', index: 0 } })
    const mid = lerpState(a, b, 0.5)
    expect(mid.vortexSpeed).toBeCloseTo(1)
    expect(mid.planets[1]!.emphasis).toBeCloseTo((1 + FOCUS_DIM) / 2)
    expect(mid.planets[0]!.emphasis).toBe(1)
  })

  it('moves the camera continuously when the focus changes', () => {
    const tween = new SceneTween(resolveScene({ ...base, focus: { target: 'overview' } }))
    tween.to({ ...base, focus: { target: 'blackHole' } }, 900, 0)
    let prev = tween.at(0).camera
    for (let t = 16; t <= 900; t += 16) {
      const cam = tween.at(t).camera
      expect(Math.hypot(cam.x - prev.x, cam.y - prev.y)).toBeLessThan(0.05)
      expect(Math.abs(Math.log(cam.zoom / prev.zoom))).toBeLessThan(0.05)
      prev = cam
    }
    expect(prev.zoom).toBeCloseTo(2)
  })
})
