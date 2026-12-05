import { act1Copy } from '@unwrapped/content/copy/act1'
import { describe, expect, it } from 'vitest'

import { fixtureViewModel } from '@/routes/story/lab/fixtures'

import { universeStory } from './index'
import { compositionValue, drawnPlanets, topLabelText } from './model'
import { UNIVERSE_FRAME_ZOOM, universeScene } from './scene'
import { labelAnchor } from './universe-composition'

describe('1.3 your universe', () => {
  it.each([
    ['full', true, true],
    ['no-agent', true, true],
    ['no-github', true, true],
    ['quiz-only', false, false],
    ['sparse', true, false],
  ] as const)('under %s: available %s, babel fish %s', (role, expected, babel) => {
    const vm = fixtureViewModel(role)
    expect(universeStory.available(vm)).toBe(expected)
    expect(compositionValue(vm)?.babelFish ?? false).toBe(babel)
  })

  it('draws as many planets as the headline counts (up to eight), largest first and in focus', () => {
    const full = fixtureViewModel('full')
    const c = compositionValue(full)!
    const scene = universeScene(full)
    expect(scene.planets).toHaveLength(c.languageCount)
    expect(scene.planets).toHaveLength(7)
    expect(scene.planets[0]!.radius).toBeGreaterThan(scene.planets[1]!.radius)
    expect(scene.focus).toEqual({ target: 'planet', index: 0 })
    expect(universeScene(fixtureViewModel('sparse')).planets).toHaveLength(1)
  })

  it('draws eight planets for eight languages and keeps the frame zoom fixed', () => {
    const full = fixtureViewModel('full')
    const c = compositionValue(full)!
    const eight = {
      ...full,
      'universe-composition': {
        ok: true as const,
        value: {
          ...c,
          languageCount: 8,
          planets: [...c.planets, { languageId: 99, name: 'Lua', share: 10 }],
        },
      },
    }
    const scene = universeScene(eight)
    expect(scene.planets).toHaveLength(8)
    expect(drawnPlanets(compositionValue(eight)!)).toHaveLength(8)
    // Focus zoom (0.5 / r0) × camera zoom = the fixed frame zoom.
    expect((0.5 / scene.planets[0]!.radius) * scene.camera.zoom).toBeCloseTo(UNIVERSE_FRAME_ZOOM)
  })

  it('anchors labels toward the inside near the stage edges', () => {
    const at = (x: number) => ({ x: x - 10, y: 0, width: 20, height: 20 })
    expect(labelAnchor(at(40), 375)).toBe('left')
    expect(labelAnchor(at(187), 375)).toBe('center')
    expect(labelAnchor(at(340), 375)).toBe('right')
  })

  it('labels the largest planet with its share', () => {
    const c = compositionValue(fixtureViewModel('full'))!
    expect(topLabelText(drawnPlanets(c)[0]!)).toBe(
      act1Copy.planetLabel.text.replace('{language}', 'TypeScript').replace('{pct}', '48'),
    )
  })

  it('announces count, top language and share; shares the badge only with five or more', () => {
    const full = fixtureViewModel('full')
    expect(universeStory.announce(full)).toBe(
      act1Copy.planetsAnnounce.text
        .replace('{count}', '7')
        .replace('{language}', 'TypeScript')
        .replace('{pct}', '48'),
    )
    expect(universeStory.shareFrame!(full).data.badge).toBe(act1Copy.babelFish.text)
    expect(universeStory.shareFrame!(fixtureViewModel('sparse')).data.badge).toBeNull()
  })
})
