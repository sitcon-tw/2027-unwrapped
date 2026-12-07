import { GitKey } from '@unwrapped/codec'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { type CommitNode, gitFromCommits, type RepoMeta, type ReposResponse } from '../auth/commits'
import recordedCommits from '../auth/fixtures/github-commits.json'
import { json, mockFetch } from './mock-backend.test-helper'
import {
  fetchPublicCommits,
  gitFromPublicCommits,
  MAX_PUBLIC_REPOS,
  MAX_REPO_COMMITS,
  MAX_TOTAL_COMMITS,
  parsePublicCommits,
} from './public-commits'

const API = 'https://api.unwrapped.test'
const COMMITS = `GET ${API}/v1/github/users/`

// The recorded OAuth answers (auth/fixtures/github-commits.json). Without a sign-in the server
// returns the public repo only, with the same RepoMeta and CommitNodes
// (crates/api/tests/github_public_commits.rs checks that side).
const recordedRepos = (
  recordedCommits.graphqlRepos.data as ReposResponse
).viewer.contributionsCollection.commitContributionsByRepository.map(
  (c) => c.repository as RepoMeta,
)
type Hist = { defaultBranchRef: { target: { history: { nodes: CommitNode[] } } } }
const history = recordedCommits.graphqlCommits.data as unknown as Record<string, Hist>
const demo = recordedRepos.find((r) => r.nameWithOwner === 'octo-cat/unwrapped-demo')!
const demoCommits = history.r1!.defaultBranchRef.target.history.nodes
const BODY = {
  login: 'octo-cat',
  year: 2026,
  repos: [demo],
  commits: [demoCommits],
  truncated: false,
  fetchedAt: '2026-12-07T10:00:00.000Z',
}

function problem(status: number, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify({ type: 'about:blank', title: 'x', status }), {
    status,
    headers: { 'content-type': 'application/problem+json', ...headers },
  })
}

function commit(oid: string): CommitNode {
  return {
    oid,
    author: { date: '2026-07-01T12:00:00+08:00' },
    additions: 1,
    deletions: 0,
    messageHeadline: 'wip',
    parents: { totalCount: 1 },
  }
}

function repo(i: number, isPrivate = false): RepoMeta {
  return {
    id: `R_${i}`,
    nameWithOwner: `octo-cat/r${i}`,
    isPrivate,
    createdAt: '2025-01-01T00:00:00Z',
    languages: { edges: [{ size: 10, node: { name: 'Rust' } }] },
  }
}

afterEach(() => vi.unstubAllGlobals())

describe('fetchPublicCommits', () => {
  it('asks the documented endpoint once, without credentials, and returns the commits', async () => {
    const { calls } = mockFetch({ [COMMITS]: () => json(BODY) })
    const result = await fetchPublicCommits(API, 'Octo-Cat')
    expect(calls).toHaveLength(1)
    expect(calls[0]!.url).toBe(`${API}/v1/github/users/Octo-Cat/commits?year=2026`)
    expect(calls[0]!.credentials).toBe('omit')
    expect(calls[0]!.authorization).toBeNull()
    expect(result).toEqual({
      kind: 'ok',
      repos: [demo],
      commits: [demoCommits],
      truncated: false,
    })
  })

  it('passes the year and the truncated flag through', async () => {
    const { calls } = mockFetch({
      [COMMITS]: () => json({ ...BODY, year: 2025, truncated: true }),
    })
    const result = await fetchPublicCommits(API, 'octo-cat', { year: 2025 })
    expect(calls[0]!.url).toBe(`${API}/v1/github/users/octo-cat/commits?year=2025`)
    expect(result.kind === 'ok' && result.truncated).toBe(true)
  })

  it('maps 404 (and 400) to not-found', async () => {
    mockFetch({ [COMMITS]: () => problem(404) })
    expect(await fetchPublicCommits(API, 'nobody')).toEqual({ kind: 'not-found' })
    mockFetch({ [COMMITS]: () => problem(400) })
    expect(await fetchPublicCommits(API, 'nobody')).toEqual({ kind: 'not-found' })
  })

  it('maps 429, 502 and 503 to unavailable, with Retry-After', async () => {
    mockFetch({ [COMMITS]: () => problem(429, { 'retry-after': '20' }) })
    expect(await fetchPublicCommits(API, 'octo-cat')).toEqual({
      kind: 'unavailable',
      retryAfter: 20,
    })
    mockFetch({ [COMMITS]: () => problem(503, { 'retry-after': '600' }) })
    expect(await fetchPublicCommits(API, 'octo-cat')).toEqual({
      kind: 'unavailable',
      retryAfter: 600,
    })
    mockFetch({ [COMMITS]: () => problem(502) })
    expect(await fetchPublicCommits(API, 'octo-cat')).toEqual({
      kind: 'unavailable',
      retryAfter: null,
    })
  })

  it('treats a network failure and a malformed answer as unavailable', async () => {
    mockFetch({})
    expect((await fetchPublicCommits(API, 'octo-cat')).kind).toBe('unavailable')
    mockFetch({ [COMMITS]: () => json({ login: 'octo-cat', year: 2026 }) })
    expect((await fetchPublicCommits(API, 'octo-cat')).kind).toBe('unavailable')
    mockFetch({ [COMMITS]: () => new Response('<html>', { status: 200 }) })
    expect((await fetchPublicCommits(API, 'octo-cat')).kind).toBe('unavailable')
  })

  it('refuses an answer about someone else or another year', async () => {
    mockFetch({ [COMMITS]: () => json({ ...BODY, login: 'someone-else' }) })
    expect((await fetchPublicCommits(API, 'octo-cat')).kind).toBe('unavailable')
    mockFetch({ [COMMITS]: () => json({ ...BODY, year: 2025 }) })
    expect((await fetchPublicCommits(API, 'octo-cat')).kind).toBe('unavailable')
  })

  it('never sends an invalid login', async () => {
    const { calls } = mockFetch({ [COMMITS]: () => json(BODY) })
    expect(await fetchPublicCommits(API, '../meta')).toEqual({ kind: 'not-found' })
    expect(calls).toHaveLength(0)
  })

  it('rejects when aborted, so a newer request owns the state', async () => {
    mockFetch({
      [COMMITS]: (req) =>
        new Promise<Response>((_, reject) =>
          req.signal.addEventListener('abort', () => reject(req.signal.reason as Error)),
        ),
    })
    const abort = new AbortController()
    const pending = fetchPublicCommits(API, 'octo-cat', { signal: abort.signal })
    abort.abort()
    await expect(pending).rejects.toBeDefined()
  })
})

describe('parsePublicCommits', () => {
  it('keeps only known fields and cuts headlines', () => {
    const body = {
      ...BODY,
      extra: 'x',
      repos: [{ ...demo, extra: 'x' }],
      commits: [[{ ...demoCommits[0]!, messageHeadline: 'h'.repeat(500), extra: 'x' }]],
    }
    const parsed = parsePublicCommits(body, 'OCTO-CAT', 2026)!
    expect(parsed).not.toHaveProperty('extra')
    expect(parsed.repos[0]).not.toHaveProperty('extra')
    expect(parsed.commits[0]![0]).not.toHaveProperty('extra')
    expect(parsed.commits[0]![0]!.messageHeadline).toHaveLength(120)
  })

  it('leaves a repo that is not public out, with its commits', () => {
    const body = {
      ...BODY,
      repos: [repo(0, true), repo(1)],
      commits: [[commit('a')], [commit('b')]],
    }
    const parsed = parsePublicCommits(body, 'octo-cat', 2026)!
    expect(parsed.repos.map((r) => r.nameWithOwner)).toEqual(['octo-cat/r1'])
    expect(parsed.commits).toEqual([[commit('b')]])
  })

  it('cuts lists past the server’s bounds and says so', () => {
    const many = Array.from({ length: MAX_REPO_COMMITS + 5 }, (_, i) => commit(`c${i}`))
    const one = parsePublicCommits(
      { ...BODY, repos: [repo(0)], commits: [many] },
      'octo-cat',
      2026,
    )!
    expect(one.commits[0]).toHaveLength(MAX_REPO_COMMITS)
    expect(one.truncated).toBe(true)

    const repos = Array.from({ length: MAX_PUBLIC_REPOS + 1 }, (_, i) => repo(i))
    const full = Array.from({ length: MAX_PUBLIC_REPOS + 1 }, (_, i) =>
      Array.from({ length: 100 }, (_, j) => commit(`r${i}c${j}`)),
    )
    const all = parsePublicCommits({ ...BODY, repos, commits: full }, 'octo-cat', 2026)!
    expect(all.repos).toHaveLength(MAX_PUBLIC_REPOS)
    expect(all.commits.flat()).toHaveLength(MAX_TOTAL_COMMITS)
    expect(all.truncated).toBe(true)
  })

  it('rejects answers that do not match the contract', () => {
    const bad: unknown[] = [
      null,
      [],
      { ...BODY, truncated: 'no' },
      { ...BODY, commits: [] },
      { ...BODY, repos: [{ ...demo, nameWithOwner: '<script>' }] },
      { ...BODY, repos: [{ ...demo, languages: null }] },
      { ...BODY, commits: [[{ ...demoCommits[0]!, additions: -1 }]] },
      { ...BODY, commits: [[{ ...demoCommits[0]!, oid: 'a b' }]] },
      { ...BODY, commits: [[{ ...demoCommits[0]!, author: null }]] },
      { ...BODY, commits: [[{ ...demoCommits[0]!, parents: {} }]] },
      { ...BODY, commits: ['x'] },
    ]
    for (const body of bad)
      expect(parsePublicCommits(body, 'octo-cat', 2026), JSON.stringify(body)).toBeNull()
  })
})

describe('gitFromPublicCommits', () => {
  it('builds the git module the way the OAuth path does', async () => {
    mockFetch({ [COMMITS]: () => json(BODY) })
    const result = await fetchPublicCommits(API, 'octo-cat')
    if (result.kind !== 'ok') throw new Error(result.kind)
    const git = gitFromPublicCommits(result)!
    expect(git).toEqual(gitFromCommits([demo], [demoCommits], 2026))
    // d1, d2 and s1 are 2026 commits; d3 is 2025.
    expect(git.module[GitKey.commits]).toBe(3)
    expect(git.repos).toEqual([
      { hash: 0, nameWithOwner: 'octo-cat/unwrapped-demo', isPrivate: false },
    ])
    expect(git.publicTop.repos).toHaveLength(1)
  })

  it('is undefined for a year without commits', () => {
    const result = { kind: 'ok' as const, repos: [demo], commits: [demoCommits], truncated: false }
    expect(gitFromPublicCommits(result, 2024)).toBeUndefined()
  })
})
