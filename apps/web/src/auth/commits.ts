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

/** Most repos read for a year, the ones with the most commits first. */
export const MAX_REPOS = 500
/**
 * GitHub's cap on `commitContributionsByRepository` for one time window. A window that lists
 * this many may have more: it is read again as months, and a month as days (`splitWindow`).
 */
export const REPOS_PER_WINDOW = 100
/** Windows per window query (one alias each). */
export const WINDOWS_PER_QUERY = 12
/** Ids per repo-details query (GitHub's limit for `nodes(ids:)`). */
export const IDS_PER_QUERY = 100

const REPO_FIELDS = `id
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
            }`

/** Repos with commit contributions in the year, up to REPOS_PER_WINDOW (GitHub's cap). */
export const REPOS_QUERY = /* GraphQL */ `
  query UnwrappedRepos($from: DateTime!, $to: DateTime!) {
    viewer {
      id
      contributionsCollection(from: $from, to: $to) {
        commitContributionsByRepository(maxRepositories: ${REPOS_PER_WINDOW}) {
          contributions {
            totalCount
          }
          repository {
            ${REPO_FIELDS}
          }
        }
      }
    }
  }
`

/** A time window of `contributionsCollection`, both ends included. */
export interface Window {
  from: string
  to: string
}

const DAY_MS = 86_400_000
const isoSeconds = (ms: number) => new Date(ms).toISOString().replace('.000Z', 'Z')

/** The year as one window. */
export function yearWindow(year: number): Window {
  return { from: `${year}-01-01T00:00:00Z`, to: `${year}-12-31T23:59:59Z` }
}

/** A window longer than a month as its months, one up to a month as its days; a day as none. */
export function splitWindow(w: Window): Window[] {
  const from = Date.parse(w.from)
  const to = Date.parse(w.to)
  const days = Math.round((to + 1000 - from) / DAY_MS)
  if (!(days > 1)) return []
  const parts: Window[] = []
  for (let t = from; t <= to;) {
    const d = new Date(t)
    const next = days > 31 ? Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) : t + DAY_MS
    parts.push({ from: isoSeconds(t), to: isoSeconds(Math.min(next - 1000, to)) })
    t = next
  }
  return parts
}

/** One window query: each window's repos (ids and commit counts only). */
export function windowQuery(windows: Window[]): string {
  const aliases = windows
    .map(
      (w, i) =>
        `w${i}: contributionsCollection(from: ${JSON.stringify(w.from)}, to: ${JSON.stringify(w.to)}) { commitContributionsByRepository(maxRepositories: ${REPOS_PER_WINDOW}) { contributions { totalCount } repository { id } } }`,
    )
    .join('\n      ')
  return /* GraphQL */ `
  query UnwrappedRepoWindows {
    viewer {
      ${aliases}
    }
  }
`
}

/** Details of repos by node id, up to IDS_PER_QUERY. */
export const REPO_META_QUERY = /* GraphQL */ `
  query UnwrappedRepoMeta($ids: [ID!]!) {
    nodes(ids: $ids) {
      ... on Repository {
        ${REPO_FIELDS}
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

export interface RepoContribution {
  /** Absent in recordings made before the list was read past GitHub's cap. */
  contributions?: { totalCount: number } | null
  repository: RepoMeta | null
}

export interface ReposResponse {
  viewer: {
    id: string
    contributionsCollection: {
      commitContributionsByRepository: RepoContribution[]
    }
  }
}

type WindowResponse = {
  viewer: Record<
    string,
    {
      commitContributionsByRepository:
        | ({
            contributions?: { totalCount: number } | null
            repository: { id: string } | null
          } | null)[]
        | null
    } | null
  >
}

type RepoMetaResponse = { nodes: (Partial<RepoMeta> | null)[] | null }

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

const validRepo = (r: Partial<RepoMeta> | null | undefined): r is RepoMeta =>
  !!r?.id && !!r.nameWithOwner

function chunks<T>(items: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

/**
 * The year's repos with the user's commits, the most commits first, up to `maxRepos`. GitHub
 * lists at most REPOS_PER_WINDOW per window: when the year reaches that, it is read again by
 * month, and a month that reaches it by day, and the counts are added up. A day that still
 * reaches it keeps GitHub's first REPOS_PER_WINDOW.
 */
export async function listRepos(
  graphql: GraphQL,
  year: number,
  maxRepos: number = MAX_REPOS,
): Promise<{ viewerId: string; repos: RepoMeta[] }> {
  const res = await graphql<ReposResponse>(REPOS_QUERY, { ...yearWindow(year) })
  const first = res.viewer.contributionsCollection.commitContributionsByRepository
  const metas = new Map<string, RepoMeta>()
  for (const c of first) if (validRepo(c.repository)) metas.set(c.repository.id, c.repository)
  if (first.length < REPOS_PER_WINDOW)
    return { viewerId: res.viewer.id, repos: [...metas.values()].slice(0, maxRepos) }

  const counts = new Map<string, number>()
  let pending = splitWindow(yearWindow(year))
  while (pending.length > 0) {
    const batches = chunks(pending, WINDOWS_PER_QUERY)
    const answers = await Promise.all(
      batches.map((b) => graphql<WindowResponse>(windowQuery(b), {})),
    )
    pending = []
    batches.forEach((batch, k) =>
      batch.forEach((w, i) => {
        const list = answers[k]!.viewer[`w${i}`]?.commitContributionsByRepository ?? []
        // A window at the cap is read again in parts; only uncut windows are counted.
        const parts = list.length >= REPOS_PER_WINDOW ? splitWindow(w) : []
        if (parts.length > 0) return void pending.push(...parts)
        for (const c of list) {
          const id = c?.repository?.id
          if (id) counts.set(id, (counts.get(id) ?? 0) + (c.contributions?.totalCount ?? 0))
        }
      }),
    )
  }
  const ranked = [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxRepos)
    .map(([id]) => id)
  const missing = ranked.filter((id) => !metas.has(id))
  const found = await Promise.all(
    chunks(missing, IDS_PER_QUERY).map((ids) =>
      graphql<RepoMetaResponse>(REPO_META_QUERY, { ids }),
    ),
  )
  for (const r of found.flatMap((f) => f.nodes ?? [])) if (validRepo(r)) metas.set(r.id, r)
  return {
    viewerId: res.viewer.id,
    repos: ranked.map((id) => metas.get(id)).filter((r): r is RepoMeta => !!r),
  }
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
  maxRepos: number = MAX_REPOS,
): Promise<{ repos: RepoMeta[]; commits: CommitNode[][] }> {
  const { viewerId, repos } = await listRepos(graphql, year, maxRepos)
  const commits: CommitNode[][] = repos.map(() => [])
  // The window is padded by two days: the year filter runs later on each commit's own offset.
  const vars = {
    author: viewerId,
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
