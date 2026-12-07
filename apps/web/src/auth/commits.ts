// The year's git module from the user's own GitHub commits. Every git story reads it instead of
// the collector's local module; local git is only the fallback (model build.ts). `fetchCommits`
// reads them after OAuth; without a sign-in the backend reads the ones in public repos the same
// way (crates/api/src/github/public_commits.rs, api/public-commits.ts) and `gitFromCommits`
// turns either into the module. Keep the queries and bounds here and there in step.
//
// What GitHub gives: commits on each repo's default branch authored by the viewer, with author
// time and offset, additions / deletions and the subject. What it does not: per-file line
// counts. A commit's lines are split across the repo's languages by GitHub's byte breakdown,
// and a commit above HUGE_COMMIT_LINES counts no lines (lock files, vendored or generated code).
// Subjects are matched against the fix / revert word list and dropped; only the aggregates in
// `GitHubGit` are kept.

import { gitFeatures, GitKey, localTime, type GitCommit, type GitRepoInfo } from '@unwrapped/codec'
import languagesDict from '@unwrapped/codec/dict/languages.json' with { type: 'json' }
import { commitWordMatcher } from '@unwrapped/content'
import type { GitHubGit } from '@unwrapped/model'

/** Repos with commit contributions in the year (GitHub caps this list at 100). */
export const REPOS_QUERY = /* GraphQL */ `
  query UnwrappedRepos($from: DateTime!, $to: DateTime!) {
    viewer {
      id
      contributionsCollection(from: $from, to: $to) {
        commitContributionsByRepository(maxRepositories: 100) {
          repository {
            id
            nameWithOwner
            isPrivate
            createdAt
            languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
              edges {
                size
                node {
                  name
                }
              }
            }
          }
        }
      }
    }
  }
`

/** Repos per history query, pages per repo and commits overall: bounds on time and rate limit. */
export const REPOS_PER_QUERY = 5
export const MAX_PAGES_PER_REPO = 10
export const MAX_COMMITS = 6000
/** A commit changing more lines than this counts none (stand-in for the collector's file rules). */
export const HUGE_COMMIT_LINES = 5000

export interface RepoMeta {
  id: string
  nameWithOwner: string
  isPrivate: boolean
  createdAt: string
  languages?: { edges: ({ size: number; node: { name: string } | null } | null)[] | null } | null
}

export interface ReposResponse {
  viewer: {
    id: string
    contributionsCollection: {
      commitContributionsByRepository: { repository: RepoMeta | null }[]
    }
  }
}

export interface CommitNode {
  oid: string
  author: { date: string | null } | null
  additions: number
  deletions: number
  messageHeadline: string
  parents: { totalCount: number }
}

interface HistoryPage {
  pageInfo: { hasNextPage: boolean; endCursor: string | null }
  nodes: (CommitNode | null)[] | null
}

type HistoryResponse = Record<
  string,
  { defaultBranchRef: { target: { history?: HistoryPage } | null } | null } | null
>

/** One history query: up to REPOS_PER_QUERY repos, each from its own cursor. */
export function historyQuery(batch: { id: string; after: string | null }[]): string {
  const aliases = batch
    .map(
      (r, i) =>
        `r${i}: node(id: ${JSON.stringify(r.id)}) { ... on Repository { defaultBranchRef { target { ... on Commit { history(first: 100${r.after ? `, after: ${JSON.stringify(r.after)}` : ''}, author: { id: $author }, since: $since, until: $until) { pageInfo { hasNextPage endCursor } nodes { oid author { date } additions deletions messageHeadline parents(first: 2) { totalCount } } } } } } } }`,
    )
    .join('\n    ')
  return /* GraphQL */ `
  query UnwrappedCommits($author: ID!, $since: GitTimestamp!, $until: GitTimestamp!) {
    ${aliases}
  }
`
}

export type GraphQL = <T>(query: string, variables: Record<string, unknown>) => Promise<T>

/** How far reading the commits got, for the login page. */
export interface CommitProgress {
  /** Repos with commits this year. */
  repos: number
  /** Repos read to their last page (or to a limit). */
  reposDone: number
  /** Commits read so far. */
  commits: number
}

/** History queries in flight at once. */
export const CONCURRENT_QUERIES = 3

/**
 * Every commit of the year's repos, per repo (same order as `repos`). Up to
 * CONCURRENT_QUERIES history queries run at once; a repo's next page is queued after its
 * previous one returns. `onProgress` fires once the repo list is known and after each query.
 */
export async function fetchCommits(
  graphql: GraphQL,
  year: number,
  onProgress?: (progress: CommitProgress) => void,
): Promise<{ repos: RepoMeta[]; commits: CommitNode[][] }> {
  const res = await graphql<ReposResponse>(REPOS_QUERY, {
    from: `${year}-01-01T00:00:00Z`,
    to: `${year}-12-31T23:59:59Z`,
  })
  const repos = res.viewer.contributionsCollection.commitContributionsByRepository
    .map((c) => c.repository)
    .filter((r): r is RepoMeta => !!r?.id && !!r.nameWithOwner)
  const commits: CommitNode[][] = repos.map(() => [])
  // The window is padded by two days: the year filter runs later on each commit's own offset.
  const vars = {
    author: res.viewer.id,
    since: `${year - 1}-12-30T00:00:00Z`,
    until: `${year + 1}-01-02T00:00:00Z`,
  }
  const queue = repos.map((r, index) => ({
    index,
    id: r.id,
    after: null as string | null,
    pages: 0,
  }))
  let total = 0
  let done = 0
  const emit = () => onProgress?.({ repos: repos.length, reposDone: done, commits: total })
  emit()
  const worker = async () => {
    while (queue.length > 0 && total < MAX_COMMITS) {
      const batch = queue.splice(0, REPOS_PER_QUERY)
      const data = await graphql<HistoryResponse>(historyQuery(batch), vars)
      batch.forEach((r, j) => {
        const page = data[`r${j}`]?.defaultBranchRef?.target?.history
        const nodes = (page?.nodes ?? []).filter((n): n is CommitNode => !!n)
        commits[r.index]!.push(...nodes)
        total += nodes.length
        const pages = r.pages + 1
        if (page?.pageInfo.hasNextPage && page.pageInfo.endCursor && pages < MAX_PAGES_PER_REPO)
          queue.push({ ...r, after: page.pageInfo.endCursor, pages })
        else done++
      })
      emit()
    }
  }
  await Promise.all(Array.from({ length: CONCURRENT_QUERIES }, worker))
  if (done < repos.length) {
    done = repos.length
    emit()
  }
  return { repos, commits }
}

// ---------------------------------------------------------------------------
// Pure conversion

const LANGUAGE_IDS = new Map<string, number>()
for (const e of languagesDict.entries) {
  LANGUAGE_IDS.set(e.name.toLowerCase(), e.id)
  LANGUAGE_IDS.set(e.key.toLowerCase(), e.id)
}

/** Our language id for a GitHub (linguist) language name; 0 = other. */
export function languageIdOf(name: string): number {
  return LANGUAGE_IDS.get(name.toLowerCase()) ?? 0
}

/** Offset in minutes from an ISO 8601 string ("+08:00", "Z"); undefined if absent. */
function isoOffset(iso: string): number | undefined {
  const m = /(?:([+-])(\d{2}):?(\d{2})|Z)$/.exec(iso)
  if (!m) return undefined
  if (!m[1]) return 0
  const v = Number(m[2]) * 60 + Number(m[3])
  return m[1] === '-' ? -v : v
}

/** Language id -> share of the repo's bytes (sums to 1); {0: 1} when GitHub knows none. */
function languageShares(repo: RepoMeta): [number, number][] {
  const sizes = new Map<number, number>()
  for (const e of repo.languages?.edges ?? []) {
    if (!e?.node || !(e.size > 0)) continue
    const id = languageIdOf(e.node.name)
    sizes.set(id, (sizes.get(id) ?? 0) + e.size)
  }
  const total = [...sizes.values()].reduce((a, b) => a + b, 0)
  return total > 0 ? [...sizes].map(([id, n]) => [id, n / total]) : [[0, 1]]
}

/**
 * Commits -> the git module, the repo names its hashes stand for, and the public-only top
 * repos. Null when the year has no commit. Merges are skipped and commits seen in two repos
 * (forks) count once, like the collector.
 */
export function gitFromCommits(
  repos: RepoMeta[],
  commits: CommitNode[][],
  year: number,
): GitHubGit | null {
  const seen = new Set<string>()
  const all: GitCommit[] = []
  const infos: GitRepoInfo[] = repos.map((r, i) => {
    const created = Date.parse(r.createdAt)
    return { hash: i, rootAt: Number.isNaN(created) ? undefined : Math.floor(created / 1000) }
  })
  repos.forEach((repo, index) => {
    const shares = languageShares(repo)
    for (const c of commits[index] ?? []) {
      if (!c.oid || seen.has(c.oid) || c.parents.totalCount > 1) continue
      const date = c.author?.date
      if (!date) continue
      const ms = Date.parse(date)
      const offset = isoOffset(date)
      if (Number.isNaN(ms) || offset === undefined) continue
      const at = Math.floor(ms / 1000)
      if (localTime(at, offset).year !== year) continue
      seen.add(c.oid)
      const huge = c.additions + c.deletions > HUGE_COMMIT_LINES
      const added = huge ? 0 : Math.max(0, c.additions)
      const deleted = huge ? 0 : Math.max(0, c.deletions)
      all.push({
        hash: c.oid,
        at,
        offset,
        repo: index,
        langs: new Map(shares.map(([id, s]) => [id, [added * s, deleted * s]])),
        added,
        deleted,
        fix: commitWordMatcher.fix(c.messageHeadline ?? ''),
        revert: commitWordMatcher.revert(c.messageHeadline ?? ''),
      })
    }
  })
  const module = gitFeatures(all, infos, year)
  if (!module) return null
  const publicOnly = gitFeatures(
    all.filter((c) => !repos[c.repo]!.isPrivate),
    infos,
    year,
  )
  return {
    module,
    repos: repos.map((r, i) => ({
      hash: i,
      nameWithOwner: r.nameWithOwner,
      isPrivate: r.isPrivate,
    })),
    publicTop: publicOnly
      ? {
          repos: [...publicOnly[GitKey.topRepos]],
          stats: [...(publicOnly[GitKey.topRepoStats] ?? [])],
        }
      : { repos: [], stats: [] },
  }
}
