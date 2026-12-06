import { afterEach, describe, expect, it, vi } from 'vitest'

import { json, mockFetch } from '../api/mock-backend.test-helper'
import recorded from './fixtures/github-recorded.json'
import { recordedGraphql } from './github-graphql.test-helper'
import {
  type FollowUpResponse,
  fetchGitHubSnapshot,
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

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('toGitHubSnapshot (recorded responses)', () => {
  const snap = toGitHubSnapshot({ snapshot: snapshotData, followUp: followUpData }, 2026, NOW)

  it('maps every field', () => {
    expect(snap).toMatchObject(EXPECTED)
  })

  it('keeps only 2026 in the calendar, one count per day from Jan 1', () => {
    expect(snap.calendar.firstDay).toBe('2026-01-01')
    expect(snap.calendar.counts).toHaveLength(365)
    expect(snap.calendar.counts.reduce((a, b) => a + b, 0)).toBe(snap.totalContributions)
  })

  it('carries no email address (the login never asks for user:email)', () => {
    expect(snap).not.toHaveProperty('emails')
    expect(JSON.stringify(snap)).not.toContain('@')
  })

  it('never contains a token', () => {
    expect(JSON.stringify(snap)).not.toMatch(/gho_|token/i)
  })

  it('flags private repos so share images can hide their names', () => {
    const viewer = snapshotData.viewer
    const withPrivate: SnapshotResponse = {
      viewer: {
        ...viewer,
        repositories: {
          nodes: [
            ...(viewer.repositories.nodes ?? []),
            { nameWithOwner: 'octo-cat/secret', isPrivate: true },
          ],
        },
        repositoriesContributedTo: {
          nodes: [
            { nameWithOwner: 'acme/internal', isPrivate: true },
            { nameWithOwner: 'octo-cat/secret', isPrivate: false },
          ],
        },
      },
    }
    const y = 'y2026'
    const followUp: FollowUpResponse = {
      ...followUpData,
      viewer: {
        ...followUpData.viewer,
        [y]: {
          contributionCalendar: { totalContributions: 1 },
          commitContributionsByRepository: [
            {
              repository: {
                nameWithOwner: 'acme/internal',
                isPrivate: true,
                primaryLanguage: null,
              },
              contributions: { totalCount: 999 },
            },
          ],
        },
      },
    }
    const s = toGitHubSnapshot({ snapshot: withPrivate, followUp }, 2026, NOW)
    expect(s.publicRepos).toContainEqual({ nameWithOwner: 'octo-cat/secret', isPrivate: true })
    expect(s.publicRepos).toContainEqual({ nameWithOwner: 'acme/internal', isPrivate: true })
    expect(s.publicRepos).toContainEqual({ nameWithOwner: 'octo-cat/dotfiles' })
    expect(s.yearTopRepos?.find((r) => r.year === 2026)).toEqual({
      year: 2026,
      nameWithOwner: 'acme/internal',
      commits: 999,
      isPrivate: true,
    })
  })
})

describe('fetchGitHubSnapshot', () => {
  it('queries GitHub with the token, no cookies, and builds the same snapshot', async () => {
    const graphqlBodies: { query: string; variables: Record<string, string> }[] = []
    const { calls } = mockFetch({
      [`POST ${GITHUB_GRAPHQL}`]: (_req, body) => {
        const b = body as { query: string; variables: Record<string, string> }
        graphqlBodies.push(b)
        return json(recordedGraphql(b))
      },
    })
    const snap = await fetchGitHubSnapshot('gho_secret', { now: NOW })
    expect(snap).toMatchObject(EXPECTED)
    // Two snapshot rounds, then the year's repos and their commits: GraphQL only, no REST call
    // such as /user/emails.
    expect(calls.map((c) => c.url)).toEqual([
      GITHUB_GRAPHQL,
      GITHUB_GRAPHQL,
      GITHUB_GRAPHQL,
      GITHUB_GRAPHQL,
    ])
    expect(snap.git?.repos.map((r) => r.nameWithOwner)).toEqual([
      'octo-cat/secret-lab',
      'octo-cat/unwrapped-demo',
    ])
    const history = graphqlBodies.find((b) => b.query.includes('UnwrappedCommits'))
    expect(history!.variables).toEqual({
      author: 'U_octo',
      since: '2025-12-30T00:00:00Z',
      until: '2027-01-02T00:00:00Z',
    })
    for (const c of calls) {
      expect(c.authorization).toBe('bearer gho_secret')
      expect(c.credentials).toBe('omit')
    }
    expect(graphqlBodies[0]!.variables).toEqual({
      from: '2026-01-01T00:00:00Z',
      to: '2026-12-31T23:59:59Z',
    })
    const followUp = graphqlBodies.find((b) => b.query.includes('UnwrappedFollowUp'))!
    expect(followUp.variables.external).toBe(
      'is:pr author:octo-cat -user:octo-cat created:2026-01-01..2026-12-31',
    )
    expect(followUp.variables.externalMerged).toContain('is:merged')
    expect(followUp.query).toContain('y2021: contributionsCollection')
  })

  it('keeps the snapshot without commits when reading them fails (local git takes over)', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    mockFetch({
      [`POST ${GITHUB_GRAPHQL}`]: (_req, body) =>
        (body as { query: string }).query.includes('UnwrappedRepos')
          ? json({ errors: [{ message: 'Resource not accessible' }] })
          : json(recordedGraphql(body)),
    })
    const snap = await fetchGitHubSnapshot('gho_x', { now: NOW })
    expect(snap).toMatchObject(EXPECTED)
    expect(snap.git).toBeUndefined()
  })

  it('rejects on GraphQL errors', async () => {
    mockFetch({
      [`POST ${GITHUB_GRAPHQL}`]: () => json({ errors: [{ message: 'Bad credentials' }] }),
    })
    await expect(fetchGitHubSnapshot('gho_x')).rejects.toThrow('Bad credentials')
  })
})
