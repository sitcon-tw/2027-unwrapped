import { GitKey, GitReposKey, MetaKey, type Payload } from '@unwrapped/codec'
import { buildViewModel } from '@unwrapped/model'
import { describe, expect, it } from 'vitest'

import recordedCommits from './fixtures/github-commits.json'
import {
  type CommitNode,
  type CommitProgress,
  type GraphQL,
  fetchCommits,
  gitFromCommits,
  historyQuery,
  languageIdOf,
  listRepos,
  REPOS_PER_WINDOW,
  type RepoMeta,
  type ReposResponse,
} from './commits'
import recorded from './fixtures/github-recorded.json'
import { toGitHubSnapshot } from './snapshot'

const repos = (
  recordedCommits.graphqlRepos.data as ReposResponse
).viewer.contributionsCollection.commitContributionsByRepository.map(
  (c) => c.repository as RepoMeta,
)
type Hist = { defaultBranchRef: { target: { history: { nodes: CommitNode[] } } } }
const data = recordedCommits.graphqlCommits.data as unknown as Record<string, Hist>
const commits = [data.r0!, data.r1!].map((r) => r.defaultBranchRef.target.history.nodes)

describe('gitFromCommits', () => {
  const git = gitFromCommits(repos, commits, 2026)!

  it('counts the year’s own commits once: no merges, no other year, no repeat', () => {
    // secret-lab s1..s4 (s5 is a merge), unwrapped-demo d1, d2 (d3 is 2025, s1 seen already).
    expect(git.module[GitKey.commits]).toBe(6)
    expect(git.module[GitKey.repos][GitReposKey.active]).toBe(2)
    // secret-lab was created in 2026, unwrapped-demo in 2025.
    expect(git.module[GitKey.repos][GitReposKey.created]).toBe(1)
  })

  it('reads time and offset from the author date', () => {
    const [at, offset] = git.module[GitKey.firstCommit]
    expect(offset).toBe(480)
    expect(new Date(at * 1000).toISOString()).toBe('2026-03-01T15:10:00.000Z')
    // s1 23:10, s2 00:40, s3 01:05 local: two of six commits before 06:00.
    expect(git.module[GitKey.lateNight]).toBe(333)
  })

  it('counts lines but skips a huge commit, and splits them by the repo’s languages', () => {
    expect(git.module[GitKey.linesAdded]).toBe(120 + 40 + 30 + 50 + 20)
    expect(git.module[GitKey.linesDeleted]).toBe(10 + 5 + 30 + 10 + 2)
    const langs = new Map(git.module[GitKey.languages])
    expect(langs.has(languageIdOf('Go'))).toBe(true)
    expect(langs.has(languageIdOf('TypeScript'))).toBe(true)
    expect(languageIdOf('TypeScript')).not.toBe(0)
  })

  it('matches fix and revert subjects', () => {
    expect(git.module[GitKey.fixes]).toBe(1)
    expect(git.module[GitKey.reverts]).toBe(1)
  })

  it('names the repos, and ranks the public ones apart for share images', () => {
    const name = (hash: number) => git.repos.find((r) => r.hash === hash)?.nameWithOwner
    expect(git.module[GitKey.topRepos].map((r) => name(r[0]))).toEqual([
      'octo-cat/secret-lab',
      'octo-cat/unwrapped-demo',
    ])
    expect(git.publicTop.repos.map((r) => name(r[0]))).toEqual(['octo-cat/unwrapped-demo'])
    expect(git.publicTop.stats[0]).toEqual([82, 2, languageIdOf('TypeScript')])
  })

  it('is null for a year without commits', () => {
    expect(gitFromCommits(repos, commits, 2024)).toBeNull()
  })
})

/** A pasted string without a git module: the stories must still read the GitHub one. */
const LOCAL_NONE: Payload = [
  {
    [MetaKey.collector]: 'test',
    [MetaKey.agent]: 0,
    [MetaKey.nonce]: 1,
    [MetaKey.generatedAt]: 0,
    [MetaKey.tzOffset]: 480,
    [MetaKey.modules]: [],
    [MetaKey.ranges]: [],
    [MetaKey.dicts]: [0, 0, 0, 0, 0, 0, 0],
    [MetaKey.year]: 2026,
    [MetaKey.collectSeconds]: 0,
  },
]

describe('the view-model reads GitHub commits instead of local git', () => {
  const snapshot = toGitHubSnapshot(
    {
      snapshot: recorded.graphqlSnapshot.data,
      followUp: recorded.graphqlFollowUp.data,
    },
    2026,
  )
  // Story 1.5 needs 30 commits in the year: 30 more on the private repo.
  const extra: CommitNode[] = Array.from({ length: 30 }, (_, i) => ({
    oid: `x${i}`,
    author: { date: `2026-07-${String(i + 1).padStart(2, '0')}T12:00:00+08:00` },
    additions: 1,
    deletions: 0,
    messageHeadline: 'wip',
    parents: { totalCount: 1 },
  }))
  snapshot.git = gitFromCommits(repos, [[...commits[0]!, ...extra], commits[1]!], 2026)!

  it('names the top repo on screen and offers the top public one for sharing', () => {
    const vm = buildViewModel(LOCAL_NONE, snapshot)
    const top = vm['top-project']
    expect(top.ok && top.value).toMatchObject({
      name: 'octo-cat/secret-lab',
      isPrivate: true,
      commits: 34,
      share: 94,
      publicAlt: { name: 'octo-cat/unwrapped-demo', isPrivate: false, commits: 2, share: 6 },
    })
    const j = vm['answer-journeys']
    expect(j.ok && j.value.publicRepos?.map((r) => r.name)).toEqual(['octo-cat/unwrapped-demo'])
    expect(vm.meta.has.git).toBe(true)
  })
})

describe('fetchCommits', () => {
  it('pages each repo from its own cursor and stops when GitHub has no more', async () => {
    const queries: string[] = []
    const progress: CommitProgress[] = []
    let round = 0
    const page = (oid: string, next: string | null) => ({
      defaultBranchRef: {
        target: {
          history: {
            pageInfo: { hasNextPage: next !== null, endCursor: next },
            nodes: [
              {
                oid,
                author: { date: '2026-01-05T10:00:00Z' },
                additions: 1,
                deletions: 0,
                messageHeadline: 'x',
                parents: { totalCount: 1 },
              },
            ],
          },
        },
      },
    })
    const out = await fetchCommits(
      <T>(query: string) => {
        queries.push(query)
        if (query.includes('UnwrappedRepos'))
          return Promise.resolve(recordedCommits.graphqlRepos.data as T)
        round++
        return Promise.resolve(
          (round === 1
            ? { r0: page('a', 'c1'), r1: page('b', null) }
            : { r0: page('c', null) }) as T,
        )
      },
      2026,
      (p) => progress.push(p),
    )
    expect(out.commits.map((c) => c.map((n) => n.oid))).toEqual([['a', 'c'], ['b']])
    // Repo list known, first batch (demo done), second page (secret done).
    expect(progress).toEqual([
      { repos: 2, reposDone: 0, commits: 0 },
      { repos: 2, reposDone: 1, commits: 2 },
      { repos: 2, reposDone: 2, commits: 3 },
    ])
    expect(queries).toHaveLength(3)
    expect(queries[2]).toContain('after: "c1"')
    expect(queries[2]).toContain('node(id: "R_secret")')
    expect(queries[2]).not.toContain('R_demo')
  })

  it('quotes ids and cursors as GraphQL strings', () => {
    expect(historyQuery([{ id: 'R"x', after: 'a b' }])).toContain('node(id: "R\\"x")')
  })
})

describe('listRepos past GitHub’s cap of a window', () => {
  /** (id, day, commits): 150 repos in March, 5 a day, and 20 in June. */
  const contributions = [
    ...Array.from({ length: 150 }, (_, i) => ({
      id: `M${i}`,
      day: `2026-03-${String((i % 30) + 1).padStart(2, '0')}`,
      count: i + 2,
    })),
    ...Array.from({ length: 20 }, (_, i) => ({ id: `J${i}`, day: '2026-06-10', count: 1 })),
  ]
  const meta = (id: string): RepoMeta => ({
    id,
    nameWithOwner: `octo/${id}`,
    isPrivate: false,
    createdAt: '2025-01-01T00:00:00Z',
  })
  const between = (from: string, to: string) =>
    contributions
      .filter((c) => c.day >= from.slice(0, 10) && c.day <= to.slice(0, 10))
      .sort((a, b) => b.count - a.count)
      .slice(0, REPOS_PER_WINDOW)

  function fake() {
    const queries: string[] = []
    const answer = <T>(query: string, variables: Record<string, unknown>): T => {
      queries.push(query)
      if (query.includes('UnwrappedRepos(')) {
        const list = between(variables.from as string, variables.to as string)
        return {
          viewer: {
            id: 'U_1',
            contributionsCollection: {
              commitContributionsByRepository: list.map((c) => ({
                contributions: { totalCount: c.count },
                repository: meta(c.id),
              })),
            },
          },
        } as T
      }
      if (query.includes('UnwrappedRepoWindows')) {
        const viewer: Record<string, unknown> = {}
        for (const m of query.matchAll(
          /(w\d+): contributionsCollection\(from: "([^"]+)", to: "([^"]+)"\)/g,
        ))
          viewer[m[1]!] = {
            commitContributionsByRepository: between(m[2]!, m[3]!).map((c) => ({
              contributions: { totalCount: c.count },
              repository: { id: c.id },
            })),
          }
        return { viewer } as T
      }
      return { nodes: (variables.ids as string[]).map(meta) } as T
    }
    const graphql: GraphQL = (query, variables) => Promise.resolve(answer(query, variables))
    return { graphql, queries }
  }

  it('reads the year by month and a full month by day, most commits first', async () => {
    const { graphql, queries } = fake()
    const { viewerId, repos } = await listRepos(graphql, 2026, 160)
    expect(viewerId).toBe('U_1')
    expect(repos).toHaveLength(160)
    expect(new Set(repos.map((r) => r.id)).size).toBe(160)
    expect(repos.slice(0, 2).map((r) => r.id)).toEqual(['M149', 'M148'])
    // All 150 March repos, then 10 of June's.
    expect(repos.filter((r) => r.id.startsWith('M'))).toHaveLength(150)
    // Year, months (one query), March's days (three queries), details of those not in the year's list.
    expect(queries.filter((q) => q.includes('UnwrappedRepoWindows'))).toHaveLength(4)
    expect(queries.filter((q) => q.includes('UnwrappedRepoMeta'))).toHaveLength(1)
  })

  it('reads the year once when it is under the cap', async () => {
    contributions.splice(50)
    const { graphql, queries } = fake()
    const { repos } = await listRepos(graphql, 2026)
    expect(repos).toHaveLength(50)
    expect(queries).toHaveLength(1)
  })
})
