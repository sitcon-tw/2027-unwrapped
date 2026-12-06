import { describe, expect, it } from 'vitest'

import {
  CALM_INTENSITY,
  composeScene,
  galaxyCore,
  largestGap,
  placeCore,
  screenOf,
} from './compose'
import { HOST_FIRST_SCENE } from './host'
import { PRESETS } from './presets'

const phone = { width: 375, height: 812 }
const desktop = { width: 1440, height: 900 }

describe('placeCore', () => {
  it('puts the core exactly at the asked screen point', () => {
    const core = galaxyCore(HOST_FIRST_SCENE)
    const s = placeCore(HOST_FIRST_SCENE, core, 120, 500, 0.7, phone)
    const p = screenOf(s, core, phone)
    expect(p.x).toBeCloseTo(120, 6)
    expect(p.y).toBeCloseTo(500, 6)
  })
})

describe('largestGap', () => {
  it('finds the empty band between the title block and the call to action', () => {
    const gap = largestGap(
      [
        { top: 40, bottom: 60 },
        { top: 70, bottom: 160 },
        { top: 164, bottom: 190 },
        { top: 560, bottom: 600 },
        { top: 610, bottom: 780 },
      ],
      phone,
    )
    expect(gap).toEqual({ top: 190, bottom: 560 })
  })

  it('is null with fewer than two blocks', () => {
    expect(largestGap([{ top: 0, bottom: 100 }], phone)).toBeNull()
  })
})

describe('composeScene', () => {
  it('gap: centres the galaxy core in the band, small enough to fit it', () => {
    const band = { top: 200, bottom: 560 }
    const s = composeScene(HOST_FIRST_SCENE, { kind: 'gap', band, column: null }, phone)
    const p = screenOf(s, galaxyCore(HOST_FIRST_SCENE), phone)
    expect(p.y).toBeCloseTo(380, 6)
    expect(p.x).toBeCloseTo(phone.width / 2, 6)
    expect(s.camera.zoom).toBeLessThanOrEqual(HOST_FIRST_SCENE.camera.zoom)
  })

  it('gap: falls back to calm when the band is too thin', () => {
    const s = composeScene(
      HOST_FIRST_SCENE,
      { kind: 'gap', band: { top: 300, bottom: 340 }, column: null },
      phone,
    )
    expect(s.nebula[0]!.intensity).toBeCloseTo(
      HOST_FIRST_SCENE.nebula[0]!.intensity * CALM_INTENSITY,
    )
  })

  it('calm on a phone: dimmer, farther, the core below the bottom edge', () => {
    const column = { left: 28, right: 347 }
    const s = composeScene(HOST_FIRST_SCENE, { kind: 'calm', column }, phone)
    expect(s.camera.zoom).toBeLessThan(HOST_FIRST_SCENE.camera.zoom)
    expect(s.nebula[0]!.intensity).toBeLessThan(HOST_FIRST_SCENE.nebula[0]!.intensity)
    expect(screenOf(s, galaxyCore(HOST_FIRST_SCENE), phone).y).toBeGreaterThan(phone.height)
  })

  it('calm on a desktop: out to the side, clear of the column', () => {
    const column = { left: 496, right: 944 }
    const s = composeScene(HOST_FIRST_SCENE, { kind: 'calm', column }, desktop)
    const p = screenOf(s, galaxyCore(HOST_FIRST_SCENE), desktop)
    expect(p.x).toBeGreaterThan(column.right)
    expect(p.y).toBeLessThan(desktop.height)
  })

  it('leaves framed (story) scenes alone', () => {
    const s = composeScene(PRESETS.B, { kind: 'calm', column: null }, phone)
    expect(s).toBe(PRESETS.B)
  })
})
