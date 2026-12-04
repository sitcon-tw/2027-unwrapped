import { act1Copy } from '@unwrapped/content/copy/act1'
import type { CodingPlaceVM, PlaceCode, ViewModel } from '@unwrapped/model'
import { describe, expect, it } from 'vitest'

import { PLACE_ILLUSTRATIONS } from '@/assets/illustrations'
import { fixtureViewModel } from '@/routes/story/lab/fixtures'

import { placeStory } from './index'
import { PLACE_KEYS, placeWhy, T18 } from './model'
import { layerAt } from './place'

const withPlace = (p: CodingPlaceVM): ViewModel => ({
  ...fixtureViewModel('full'),
  'coding-place': { ok: true, value: p },
})

describe('1.8 coding place', () => {
  it.each([
    ['full', true],
    // Weak signal: the association is not strong enough to claim.
    ['no-agent', false],
    ['no-github', true],
    ['quiz-only', false],
    ['sparse', false],
  ] as const)('available under %s: %s', (role, expected) => {
    expect(placeStory.available(fixtureViewModel(role))).toBe(expected)
  })

  it('has copy and an illustration for all eight places', () => {
    const codes = Object.keys(PLACE_KEYS) as PlaceCode[]
    expect(codes).toHaveLength(8)
    for (const code of codes) {
      expect(PLACE_ILLUSTRATIONS[PLACE_KEYS[code]], code).toBeTruthy()
      expect(act1Copy[`${PLACE_KEYS[code]}Why`].text, code).toBeTruthy()
    }
  })

  it('fills the evidence sentence by kind', () => {
    expect(placeWhy({ code: 'HACKATHON_FLOOR', strength: 795, evidence: { count: 19 } })).toBe(
      act1Copy.placeHackathonWhy.text.replace('{count}', '19'),
    )
    expect(placeWhy({ code: 'CAFE', strength: 600, evidence: { pct: 31.4 } })).toBe(
      act1Copy.placeCafeWhy.text.replace('{pct}', '31'),
    )
    expect(placeWhy({ code: 'LIBRARY_WINDOW', strength: 600, evidence: { hours: 3.6 } })).toBe(
      act1Copy.placeLibraryWhy.text.replace('{hours}', '4'),
    )
    expect(placeWhy({ code: 'DORM_BUNK', strength: 600, evidence: null })).toBe(
      act1Copy.placeTopBunkWhy.text,
    )
  })

  it('builds the illustration far to near, 300ms per layer', () => {
    expect(layerAt(0, T18.art, false).opacity).toBe(0)
    expect(layerAt(0, T18.art + 1000, false).opacity).toBe(1)
    expect(layerAt(1, T18.art + 299, false).opacity).toBe(0)
    expect(layerAt(3, T18.name, false)).toEqual({ opacity: 1, y: 0 })
    expect(layerAt(2, T18.art + 650, true).y).toBe(0)
  })

  it('announces and shares name and reason', () => {
    const vm = withPlace({ code: 'CAFE', strength: 700, evidence: { pct: 40 } })
    expect(placeStory.announce(vm)).toContain(act1Copy.placeCafe.text)
    expect(placeStory.shareFrame!(vm).data.hero).toBe(act1Copy.placeCafe.text)
  })
})
