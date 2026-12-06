import { buildViewModel, type GitHubSnapshot } from '@unwrapped/model'
import { describe, expect, it } from 'vitest'

import { cardAData } from '@/cards/templates/specs'
import { FIXTURES, fixtureViewModel } from '@/routes/story/lab/fixtures'

import { openSourceStory } from './index'
import { clueText, formatStars, heroCount, openSourceAnnounce, repoRows, subText } from './model'

const fullFixture = FIXTURES.full.payload

function makeGithub(overrides: Partial<GitHubSnapshot> = {}): GitHubSnapshot {
  return {
    login: 'octo',
    name: 'Octo',
    avatarUrl: 'https://avatars.githubusercontent.com/u/1',
    emails: [],
    year: 2026,
    calendar: { firstDay: '2026-01-01', counts: [1] },
    totalContributions: 1,
    contributionYears: [2026],
    contributionsByYear: [{ year: 2026, total: 1 }],
    firstRepoYear: 2024,
    pullRequests: 0,
    reviews: 0,
    issues: 0,
    externalPullRequests: 0,
    mergedExternalPullRequests: 0,
    externalMergedRepos: [],
    externalOpenedRepos: [],
    ownPublicRepos: 0,
    ownPublicStars: 0,
    publicRepos: [],
    fetchedAt: '2026-12-07T00:00:00.000Z',
    ...overrides,
  }
}

describe('story 1.8 open-source', () => {
  it.each([
    ['full', true],
    ['no-agent', true],
    ['no-github', false],
    ['quiz-only', false],
    ['sparse', false],
  ] as const)('available under %s: %s', (role, expected) => {
    expect(openSourceStory.available(fixtureViewModel(role))).toBe(expected)
  })

  it('skips without GitHub or with zero public activity', () => {
    expect(openSourceStory.available(buildViewModel(fullFixture, null, null))).toBe(false)
    expect(openSourceStory.available(buildViewModel(fullFixture, makeGithub(), null))).toBe(false)
  })

  it('plays tier A (merged-pr) with external repo names and star milestone clue', () => {
    const gh = makeGithub({
      mergedExternalPullRequests: 5,
      externalPullRequests: 6,
      reviews: 12,
      issues: 3,
      externalMergedRepos: [
        { nameWithOwner: 'vercel/next.js', stars: 128_400, prs: 2 },
        { nameWithOwner: 'sitcon-tw/2027', stars: 42, prs: 3 },
      ],
    })
    const vm = buildViewModel(fullFixture, gh, null)
    expect(openSourceStory.available(vm)).toBe(true)
    const section = vm['open-source']
    expect(section.ok).toBe(true)
    if (!section.ok) return
    expect(section.value.tier).toBe('merged-pr')
    expect(heroCount(section.value)).toBe(5)
    expect(subText(section.value)).toContain('2')
    expect(repoRows(section.value)[0]).toEqual({
      nameWithOwner: 'vercel/next.js',
      starsLabel: '★ 128.4k',
      prsLabel: '×2',
    })
    expect(clueText(section.value)).toContain('vercel/next.js')
    expect(openSourceAnnounce(vm)).toContain('vercel/next.js')
    const frame = openSourceStory.shareFrame!(vm)
    expect(frame.storyId).toBe('open-source')
    expect(frame.data.hero).toContain('5')

    expect(vm.cards.A.ok).toBe(true)
    if (vm.cards.A.ok) {
      const cardA = cardAData(vm.cards.A.value)
      expect(cardA.badgeLabels).toContain('開源貢獻')
      expect(cardA.badgeValues.some((v) => v.includes('5') && v.includes('vercel/next.js'))).toBe(
        true,
      )
    }
  })

  it('plays tier B (community) when user has issues/reviews/unmerged external PRs', () => {
    const gh = makeGithub({
      externalPullRequests: 1,
      reviews: 4,
      issues: 2,
      externalOpenedRepos: [{ nameWithOwner: 'sitcon-tw/camp', stars: 15, prs: 1 }],
    })
    const vm = buildViewModel(fullFixture, gh, null)
    expect(openSourceStory.available(vm)).toBe(true)
    const section = vm['open-source']
    expect(section.ok).toBe(true)
    if (!section.ok) return
    expect(section.value.tier).toBe('community')
    expect(heroCount(section.value)).toBe(7)
    expect(repoRows(section.value)[0]?.nameWithOwner).toBe('sitcon-tw/camp')
    expect(clueText(section.value)).toContain('review')
  })

  it('plays tier C (publisher) when user only published own public repos', () => {
    const gh = makeGithub({
      ownPublicRepos: 3,
      ownPublicStars: 25,
    })
    const vm = buildViewModel(fullFixture, gh, null)
    expect(openSourceStory.available(vm)).toBe(true)
    const section = vm['open-source']
    expect(section.ok).toBe(true)
    if (!section.ok) return
    expect(section.value.tier).toBe('publisher')
    expect(heroCount(section.value)).toBe(3)
    expect(subText(section.value)).toContain('25')
  })

  it('formats star counts compactly', () => {
    expect(formatStars(42)).toBe('42')
    expect(formatStars(1000)).toBe('1k')
    expect(formatStars(12_345)).toBe('12.3k')
  })
})
