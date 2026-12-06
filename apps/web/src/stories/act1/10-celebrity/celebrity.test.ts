import { act1Copy } from '@unwrapped/content/copy/act1'
import type { CelebrityMatch } from '@unwrapped/model'
import { describe, expect, it } from 'vitest'

import { fixtureViewModel } from '@/routes/story/lab/fixtures'
import { duration } from '@/styles/motion'

import { flipAt, flippedBy } from './celebrity'
import { celebrityStory } from './index'
import { celebrityValue, metaText, reasonTexts, similarityText, T110 } from './model'
import { celebrityScene } from './scene'

const top = () => celebrityValue(fixtureViewModel('full'))!.matches[0]!

describe('1.10 celebrity match', () => {
  it.each([
    ['full', true],
    ['no-agent', true],
    ['no-github', true],
    ['github-only', false],
    // Fewer than 30 commits.
    ['sparse', false],
  ] as const)('available under %s: %s', (role, expected) => {
    expect(celebrityStory.available(fixtureViewModel(role))).toBe(expected)
  })

  it('shows discipline and era from the VM, never country or region', () => {
    // Expected values come from the VM, so recalibrating the matcher does not break the test.
    const m = top()
    expect(metaText(m)).toBe(`${m.discipline} · ${m.era}`)
    const frame = JSON.stringify(celebrityStory.shareFrame!(fixtureViewModel('full')).data)
    expect(frame).toContain(m.discipline)
    expect(frame).not.toMatch(/美國|英國|北美|歐洲|programming/)
  })

  it('uses only positive reasons, at most two, mapped like card A', () => {
    // The full fixture's #1 shares traits with the user, and each maps to a reason line.
    const own = reasonTexts(top())
    expect(own.length).toBeGreaterThan(0)
    expect(own.length).toBeLessThanOrEqual(2)
    const lines = new Set<string>(Object.values(act1Copy).map((c) => c.text))
    for (const line of own) expect(lines.has(line)).toBe(true)
    const m: CelebrityMatch = {
      ...top(),
      reasons: [
        { feature: 'collab', direction: 'high', contribution: 1.2 },
        { feature: 'burst', direction: 'low', contribution: 0.4 },
        { feature: 'night', direction: 'high', contribution: 0.1 },
      ],
    }
    expect(reasonTexts(m)).toEqual([act1Copy.reasonSoloLow.text, act1Copy.reasonBurstLow.text])
    expect(reasonTexts({ ...m, reasons: [] })).toEqual([])
  })

  it('flips #3, #2, then #1, and lights a star per flip', () => {
    expect([flipAt(2), flipAt(1), flipAt(0)]).toEqual([T110.flip3, T110.flip2, T110.flip1])
    expect(flippedBy(T110.flip3, 3)).toBe(0)
    expect(flippedBy(T110.flip3 + duration.flip / 2, 3)).toBe(1)
    expect(flippedBy(T110.disclaimer, 3)).toBe(3)
    const vm = fixtureViewModel('full')
    const dark = celebrityScene(vm, 0).planets
    const lit = celebrityScene(vm, 3).planets
    expect(dark).toHaveLength(3)
    expect(lit[0]!.halftone).toBeGreaterThan(dark[0]!.halftone)
    // #1's star is the brightest.
    expect(lit[0]!.halftone).toBeGreaterThan(lit[1]!.halftone)
    // After one flip only #3's star is lit.
    const one = celebrityScene(vm, 1).planets
    expect(one[2]!.halftone).toBeGreaterThan(one[0]!.halftone)
  })

  it('announces #1 with similarity and reasons; shares only #1 with the disclaimer', () => {
    const vm = fixtureViewModel('full')
    const [first, second, third] = celebrityValue(vm)!.matches
    const text = celebrityStory.announce(vm)
    expect(text).toContain(first!.name)
    expect(text).toContain(similarityText(first!))
    expect(text).toContain(reasonTexts(first!)[0]!)
    expect(text).not.toContain(second!.name)
    // Cards read in rank order: #1 never shows a lower similarity than #2 or #3.
    expect(first!.similarity).toBeGreaterThanOrEqual(second!.similarity)
    expect(second!.similarity).toBeGreaterThanOrEqual(third!.similarity)
    const frame = celebrityStory.shareFrame!(vm)
    expect(frame.data.hero).toBe(first!.name)
    expect(frame.data.clue).toBe(act1Copy.celebDisclaimer.text)
    expect(JSON.stringify(frame.data)).not.toContain(second!.name)
    expect(JSON.stringify(frame.data)).not.toContain(third!.name)
  })
})
