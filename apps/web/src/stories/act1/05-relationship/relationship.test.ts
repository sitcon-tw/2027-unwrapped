import { act1Copy } from '@unwrapped/content/copy/act1'
import type { RelationshipVM, ViewModel } from '@unwrapped/model'
import { describe, expect, it } from 'vitest'

import { RELATION_BADGES } from '@/assets/illustrations'
import { fixtureViewModel } from '@/routes/story/lab/fixtures'

import { relationshipStory } from './index'
import { RELATION_KEYS, relationBadge, relationWhy } from './model'
import { relationScene } from './scene'

const withRelation = (r: RelationshipVM): ViewModel => ({
  ...fixtureViewModel('full'),
  'relationship-status': { ok: true, value: r },
})

describe('1.5 relationship status', () => {
  it.each([
    ['full', true],
    ['no-agent', true],
    ['no-github', true],
    ['quiz-only', false],
    // Fewer than 30 commits.
    ['sparse', false],
  ] as const)('available under %s: %s', (role, expected) => {
    expect(relationshipStory.available(fixtureViewModel(role))).toBe(expected)
  })

  it('has a name, reason and badge for every type', () => {
    for (const [code, keys] of Object.entries(RELATION_KEYS)) {
      expect(act1Copy[keys.name].text, code).toBeTruthy()
      expect(act1Copy[keys.why].text, code).toBeTruthy()
      expect(Object.values(RELATION_BADGES)).toContain(RELATION_BADGES[keys.name])
    }
  })

  it('fills each reason from its evidence; complicated cites reverts only', () => {
    expect(relationWhy({ code: 'TRIANGLE', evidence: { kind: 'switches', count: 57 } })).toBe(
      act1Copy.relationTriangleWhy.text.replace('{count}', '57'),
    )
    expect(relationWhy({ code: 'STEADY', evidence: { kind: 'top-repo-share', pct: 71.6 } })).toBe(
      act1Copy.relationSteadyWhy.text.replace('{pct}', '72'),
    )
    const complicated = relationWhy({
      code: 'COMPLICATED',
      evidence: { kind: 'reverts', revert: 9 },
    })
    expect(complicated).toBe(act1Copy.relationComplicatedWhy.text.replace('{revert}', '9'))
    expect(complicated).not.toMatch(/force/i)
  })

  it('uses the matching badge illustration', () => {
    expect(relationBadge({ code: 'ON_AND_OFF', evidence: { kind: 'revived', count: 3 } })).toBe(
      'badge-relation-lingering',
    )
  })

  it('arranges planets by type; on-and-off relights its dark planet', () => {
    const vm = fixtureViewModel('full')
    expect(relationScene(vm, 'STEADY').planets).toHaveLength(1)
    expect(relationScene(vm, 'TRIANGLE').planets).toHaveLength(2)
    expect(relationScene(vm, 'SINGLE').planets.length).toBeGreaterThan(2)
    const dark = relationScene(vm, 'ON_AND_OFF').planets[0]!
    const lit = relationScene(vm, 'ON_AND_OFF', true).planets[0]!
    expect(lit.halftone).toBeGreaterThan(dark.halftone)
  })

  it('announces label, type and reason, and shares badge name and reason', () => {
    const vm = withRelation({ code: 'SINGLE', evidence: { kind: 'created', count: 11 } })
    const text = relationshipStory.announce(vm)
    expect(text).toContain(act1Copy.relationLabel.text)
    expect(text).toContain(act1Copy.relationSingle.text)
    expect(text).toContain('11')
    const frame = relationshipStory.shareFrame!(vm)
    expect(frame.data.hero).toBe(act1Copy.relationSingle.text)
    expect(frame.data.support).toEqual([act1Copy.relationSingleWhy.text.replace('{count}', '11')])
  })
})
