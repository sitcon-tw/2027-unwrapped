import { act1Copy } from '@unwrapped/content/copy/act1'
import { describe, expect, it } from 'vitest'

import { FIXTURE_ROLES, fixtureViewModel } from '@/routes/story/lab/fixtures'

import { etaDoneText } from './copy'
import { prologueStory } from './index'
import { P0, PROLOGUE_MS, prologueLit } from './prologue'
import { prologueDiveScene } from './scene'

describe('P0 prologue', () => {
  it.each([
    ['full', true],
    ['no-agent', true],
    ['no-github', true],
    // Quiz-only users get no stories, so no prologue.
    ['github-only', true],
    ['sparse', true],
  ] as const)('available under %s: %s', (role, expected) => {
    expect(prologueStory.available(fixtureViewModel(role))).toBe(expected)
  })

  it('covers every fixture role', () => {
    expect(FIXTURE_ROLES).toHaveLength(5)
  })

  it('shows real seconds, minutes from 600s, and the fallback only without a number', () => {
    expect(etaDoneText(30)).toBe(act1Copy.etaDone.text.replace('{seconds}', '30'))
    expect(etaDoneText(599)).toContain('599')
    expect(etaDoneText(600)).toBe(act1Copy.etaDoneMinutes.text.replace('{minutes}', '10'))
    expect(etaDoneText(929)).toContain('15')
    expect(etaDoneText(null)).toBe(act1Copy.etaDoneFallback.text)
  })

  it('lights particles only from the jump, centre outwards over the scene duration', () => {
    expect(prologueLit(0, false)).toBe(0)
    expect(prologueLit(P0.jump - 1, false)).toBe(0)
    expect(prologueLit(P0.jump + 450, false)).toBeGreaterThan(0)
    expect(prologueLit(P0.jump + 450, false)).toBeLessThan(1)
    expect(prologueLit(P0.jump + 900, false)).toBe(1)
    // Reduced motion: no ramp.
    expect(prologueLit(P0.jump, true)).toBe(1)
  })

  it('announces the ETA and shares the done line with the bar full and the galaxy lit', () => {
    const vm = fixtureViewModel('full')
    expect(prologueStory.announce(vm)).toBe(act1Copy.etaLong.text)
    const frame = prologueStory.shareFrame!(vm)
    expect(frame.utmContent).toBe('story-prologue-computing')
    expect(frame.scene.litRatio).toBe(1)
    expect(frame.data.hero).toBe(etaDoneText(30))
    expect(frame.data.meter).toBe(1)
  })

  it('starts dark (lit 0) and far out', () => {
    const scene = prologueStory.scene(fixtureViewModel('full'))
    expect(scene.litRatio).toBe(0)
    expect(scene.camera.zoom).toBeLessThan(1)
    expect(scene.palette.primary).toBe('cream')
  })

  it('dives closer and shifts to Act 1 Orbit Blue before EXPLORE drops', () => {
    const vm = fixtureViewModel('full')
    const start = prologueStory.scene(vm)
    const dive = prologueDiveScene(vm)
    expect(dive.camera.zoom).toBeGreaterThan(start.camera.zoom)
    expect(dive.palette.primary).toBe('orbit')
    expect(dive.litRatio).toBe(1)
    expect(P0.jump).toBeLessThan(P0.dive)
    expect(P0.dive).toBeLessThan(P0.clear)
    expect(P0.clear).toBeLessThan(P0.launch)
    expect(P0.launchExit).toBeLessThan(PROLOGUE_MS)
  })
})
