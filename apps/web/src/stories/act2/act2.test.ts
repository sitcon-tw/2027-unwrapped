import { describe, expect, it } from 'vitest'

import { type FixtureRole, fixtureViewModel } from '@/routes/story/lab/fixtures'
import { ZONE_DIM } from '@/stories/common'
import { buildPlaylist, storyItems } from '@/stories/engine/playlist'

import { ACT2_DIM } from './common'

import { act2Stories } from './index'

const ROLES: FixtureRole[] = ['full', 'no-agent', 'no-github', 'quiz-only', 'sparse']

/** available() per story id, per fixture. */
const EXPECTED: Record<string, Record<FixtureRole, boolean>> = {
  // 2.0 plays in this slot under no-agent.
  'agent-lineup': {
    full: true,
    'no-agent': true,
    'no-github': true,
    'quiz-only': false,
    sparse: true,
  },
  'anger-reasons': {
    full: true,
    'no-agent': false,
    'no-github': true,
    'quiz-only': false,
    sparse: false,
  },
  'collab-styles': {
    full: true,
    'no-agent': false,
    'no-github': true,
    'quiz-only': false,
    sparse: false,
  },
  // no-agent has a leaks module, but act 2 is the single 2.0 page there.
  'mostly-harmless': {
    full: true,
    'no-agent': false,
    'no-github': true,
    'quiz-only': false,
    sparse: false,
  },
  'agent-persona': {
    full: true,
    'no-agent': false,
    'no-github': true,
    'quiz-only': false,
    sparse: true,
  },
  // sparse has no shell module: no command to gift.
  'universe-twin': {
    full: true,
    'no-agent': false,
    'no-github': true,
    'quiz-only': false,
    sparse: false,
  },
}

describe('act 2 availability', () => {
  for (const story of act2Stories) {
    it.each(ROLES)(`${story.id} under %s`, (role) => {
      expect(story.available(fixtureViewModel(role))).toBe(EXPECTED[story.id]![role])
    })
  }

  it('is the single 2.0 page without agent data, then straight on to act 3', () => {
    const items = buildPlaylist(act2Stories, fixtureViewModel('no-agent'))
    expect(items.map((i) => i.key)).toEqual(['act-2', 'agent-lineup'])
    const [solo] = storyItems(items)
    expect(solo?.duration).toBe(5000)
  })

  it('runs 2.1 for 8s with agent data', () => {
    const [lineup] = storyItems(buildPlaylist(act2Stories, fixtureViewModel('full')))
    expect(lineup?.story.id).toBe('agent-lineup')
    expect(lineup?.duration).toBe(8000)
  })

  it('plays all six for the full fixture when twins are on, five when off', () => {
    const vm = fixtureViewModel('full')
    const on = {
      features: { cards: true, twins: true, groups: true, questions: true, github: true },
      backendStatus: 'online',
      twin: { status: 'not-joined' },
    } as const
    expect(storyItems(buildPlaylist(act2Stories, vm, on))).toHaveLength(6)
    const off = { ...on, features: { ...on.features, twins: false } }
    expect(storyItems(buildPlaylist(act2Stories, vm, off)).map((i) => i.story.id)).not.toContain(
      'universe-twin',
    )
  })

  it('has a scene, an announcement and a share frame for every playable story', () => {
    for (const role of ROLES) {
      const vm = fixtureViewModel(role)
      for (const story of act2Stories.filter((s) => s.available(vm))) {
        expect(story.scene(vm).palette.primary).toBe('lavender')
        expect(story.announce(vm).length).toBeGreaterThan(0)
        const frame = story.shareFrame?.(vm)
        expect(frame?.utmContent).toBe(`story-${story.id}`)
        expect(frame?.data.act).toBe(2)
      }
    }
  })
})

describe('act 2 text dimming (V1-9)', () => {
  it('dims at full strength and covers each zone with room for the feathered edge', () => {
    for (const key of ['z1', 'z2', 'z3', 'z4'] as const) {
      const dim = ACT2_DIM[key]
      const zone = ZONE_DIM[key]
      expect(dim.strength).toBe(1)
      expect(dim.y).toBeLessThan(zone.y)
      expect(dim.y + dim.height).toBeGreaterThan(zone.y + zone.height)
    }
  })
})
