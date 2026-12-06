import { act1Copy } from '@unwrapped/content/copy/act1'
import { describe, expect, it } from 'vitest'

import { fixtureViewModel } from '@/routes/story/lab/fixtures'

import { journeyStory } from './index'
import {
  journeyRepos,
  journeyValue,
  monthCenter,
  repoName,
  streakText,
  yearFraction,
} from './model'

describe('1.6 three journeys', () => {
  it.each([
    ['full', true],
    ['no-agent', true],
    ['no-github', true],
    ['github-only', false],
    ['sparse', true],
  ] as const)('available under %s: %s', (role, expected) => {
    expect(journeyStory.available(fixtureViewModel(role))).toBe(expected)
  })

  it('names private repos GitHub knows (repo scope), and only those', () => {
    const repos = journeyRepos(journeyValue(fixtureViewModel('full'))!)
    expect(repos.map(repoName)).toEqual([
      'nat1an/unwrapped-demo',
      'nat1an/sitcon-2027-site',
      'nat1an/thesis-notes',
    ])
    const frame = journeyStory.shareFrame!(fixtureViewModel('no-github'))
    expect(JSON.stringify(frame.data)).not.toMatch(/\//)
  })

  it('draws the longest streak where it happened on the year axis', () => {
    const [top] = journeyRepos(journeyValue(fixtureViewModel('full'))!)
    // 2026-01-12 .. 2026-02-03: day 11 to the end of day 34 of 365.
    expect(yearFraction(top!.streak.from)).toBeCloseTo(11 / 365, 5)
    expect(yearFraction(top!.streak.to, true)).toBeCloseTo(34 / 365, 5)
    expect(yearFraction('2026-01-01')).toBe(0)
    expect(yearFraction('2026-12-31', true)).toBe(1)
    expect(monthCenter(11)).toBeGreaterThan(yearFraction('2026-11-01'))
    expect(monthCenter(11)).toBeLessThan(yearFraction('2026-12-01'))
  })

  it('marks streaks of three days or more only', () => {
    const repo = journeyRepos(journeyValue(fixtureViewModel('full'))!)[0]!
    expect(streakText(repo)).toBe(act1Copy.journeyStreak.text.replace('{days}', '23'))
    expect(streakText({ ...repo, longestStreak: 2 })).toBeNull()
  })

  it('draws one track when there is one repo, and announces each', () => {
    const vm = fixtureViewModel('sparse')
    expect(journeyRepos(journeyValue(vm)!)).toHaveLength(1)
    const full = journeyStory.announce(fixtureViewModel('full'))
    expect(full.match(/11/g)?.length).toBeGreaterThanOrEqual(1)
    expect(full).toContain('nat1an/unwrapped-demo')
    expect(full).toContain('nat1an/thesis-notes')
    const unnamed = journeyStory.announce(fixtureViewModel('no-github'))
    expect(unnamed.split(act1Copy.unnamedRepo.text)).toHaveLength(4)
    expect(unnamed).not.toContain(act1Copy.privateRepo.text)
  })
})
