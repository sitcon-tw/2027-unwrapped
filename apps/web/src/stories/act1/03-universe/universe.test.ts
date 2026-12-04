import { act1Copy } from '@unwrapped/content/copy/act1'
import { describe, expect, it } from 'vitest'

import { fixtureViewModel } from '@/routes/story/lab/fixtures'

import { universeStory } from './index'
import { compositionValue, drawnPlanets, topLabelText } from './model'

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

  it('grows one planet per language (renderer cap: four), largest first and in focus', () => {
    const full = fixtureViewModel('full')
    const scene = universeStory.scene(full)
    expect(scene.planets).toHaveLength(4)
    expect(scene.planets[0]!.radius).toBeGreaterThan(scene.planets[1]!.radius)
    expect(scene.focus).toEqual({ target: 'planet', index: 0 })
    expect(universeStory.scene(fixtureViewModel('sparse')).planets).toHaveLength(1)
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
