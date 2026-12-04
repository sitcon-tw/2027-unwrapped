import { afterEach, describe, expect, it, vi } from 'vitest'

import { json, mockFetch } from '../api/mock-backend.test-helper'
import recorded from './fixtures/github-recorded.json'
import {
  type FollowUpResponse,
  fetchGitHubSnapshot,
  GITHUB_EMAILS,
  GITHUB_GRAPHQL,
  type SnapshotResponse,
  toGitHubSnapshot,
} from './snapshot'

const NOW = new Date('2026-12-04T10:00:00Z')
const snapshotData = recorded.graphqlSnapshot.data as SnapshotResponse
const followUpData = recorded.graphqlFollowUp.data as unknown as FollowUpResponse

const EXPECTED = {
  login: 'octo-cat',
  name: 'Octo Cat',
  avatarUrl: 'https://avatars.githubusercontent.com/u/583231?v=4',
  emails: ['octo.cat@example.com', 'octo@example.org', '583231+octo-cat@users.noreply.github.com'],
  year: 2026,
  totalContributions: recorded.expected2026Total,
  contributionYears: [2026, 2025, 2023, 2021],
  contributionsByYear: [
    { year: 2021, total: 12 },
    { year: 2023, total: 95 },
    { year: 2025, total: 812 },
    { year: 2026, total: recorded.expected2026Total },
  ],
  firstRepoYear: 2021,
  pullRequests: 48,
  reviews: 31,
  externalPullRequests: 17,
  mergedExternalPullRequests: 11,
  publicRepos: [
    { nameWithOwner: 'octo-cat/dotfiles' },
    { nameWithOwner: 'octo-cat/unwrapped-demo' },
    { nameWithOwner: 'sitcon-tw/2027' },
  ],
  fetchedAt: '2026-12-04T10:00:00.000Z',
}

afterEach(() => vi.unstubAllGlobals())

describe('toGitHubSnapshot (recorded responses)', () => {
  const snap = toGitHubSnapshot(
    { snapshot: snapshotData, followUp: followUpData, emails: recorded.restEmails },
    2026,
    NOW,
  )

  it('maps every field', () => {
    expect(snap).toMatchObject(EXPECTED)
  })

  it('keeps only 2026 in the calendar, one count per day from Jan 1', () => {
    expect(snap.calendar.firstDay).toBe('2026-01-01')
    expect(snap.calendar.counts).toHaveLength(365)
    expect(snap.calendar.counts.reduce((a, b) => a + b, 0)).toBe(snap.totalContributions)
  })

  it('falls back to the noreply address when /user/emails failed', () => {
    const s = toGitHubSnapshot(
      { snapshot: snapshotData, followUp: followUpData, emails: null },
      2026,
      NOW,
    )
    expect(s.emails).toEqual(['583231+octo-cat@users.noreply.github.com'])
  })

  it('never contains a token', () => {
    expect(JSON.stringify(snap)).not.toMatch(/gho_|token/i)
  })
})

describe('fetchGitHubSnapshot', () => {
  it('queries GitHub with the token, no cookies, and builds the same snapshot', async () => {
    const graphqlBodies: { query: string; variables: Record<string, string> }[] = []
    const { calls } = mockFetch({
      [`POST ${GITHUB_GRAPHQL}`]: (_req, body) => {
        const b = body as { query: string; variables: Record<string, string> }
        graphqlBodies.push(b)
        return json(
          b.query.includes('UnwrappedSnapshot')
            ? recorded.graphqlSnapshot
            : recorded.graphqlFollowUp,
        )
      },
      [`GET ${GITHUB_EMAILS}`]: () => json(recorded.restEmails),
    })
    const snap = await fetchGitHubSnapshot('gho_secret', { now: NOW })
    expect(snap).toMatchObject(EXPECTED)
    for (const c of calls) {
      expect(c.authorization).toBe('bearer gho_secret')
      expect(c.credentials).toBe('omit')
    }
    expect(graphqlBodies[0]!.variables).toEqual({
      from: '2026-01-01T00:00:00Z',
      to: '2026-12-31T23:59:59Z',
    })
    expect(graphqlBodies[1]!.variables.external).toBe(
      'is:pr author:octo-cat -user:octo-cat created:2026-01-01..2026-12-31',
    )
    expect(graphqlBodies[1]!.variables.externalMerged).toContain('is:merged')
    expect(graphqlBodies[1]!.query).toContain('y2021: contributionsCollection')
  })

  it('rejects on GraphQL errors', async () => {
    mockFetch({
      [`POST ${GITHUB_GRAPHQL}`]: () => json({ errors: [{ message: 'Bad credentials' }] }),
      [`GET ${GITHUB_EMAILS}`]: () => json([]),
    })
    await expect(fetchGitHubSnapshot('gho_x')).rejects.toThrow('Bad credentials')
  })
})
