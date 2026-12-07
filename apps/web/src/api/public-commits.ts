// Public commits by username: `GET /v1/github/users/{login}/commits?year=2026` on the SITCON
// backend, which reads the year's commits in the user's public repos with its own token and keeps
// nothing. For people who do not sign in to GitHub: the answer has the shapes `fetchCommits`
// returns after OAuth, so `gitFromCommits` turns it into the same git module. Called through the
// generated client; the answer is still treated as untrusted and checked field by field.

import { type GitHubGit, UNWRAPPED_YEAR } from '@unwrapped/model'

import {
  CONCURRENT_QUERIES,
  type CommitNode,
  gitFromCommits,
  MAX_COMMITS,
  MAX_PAGES_PER_REPO,
  MAX_REPOS,
  REPOS_PER_QUERY,
  type RepoMeta,
} from '../auth/commits'
import { type FetchLike, createApiClient } from './client'
import { isGithubLogin } from './lookup'

/** What a typed login's public commits turn into. */
export type PublicCommitsResult =
  /** `truncated`: some commits were left unread (caps, or the server cut the lookup short). */
  | { kind: 'ok'; repos: RepoMeta[]; commits: CommitNode[][]; truncated: boolean }
  /** 404 (or 400): no such account. */
  | { kind: 'not-found' }
  /** 429 or 503 (lookup off, budget spent), a network failure or a bad answer: go on without. */
  | { kind: 'unavailable'; retryAfter: number | null }

export type PublicCommits = Extract<PublicCommitsResult, { kind: 'ok' }>

/** The server reads for up to 25 s; leave room for the network. */
export const PUBLIC_COMMITS_TIMEOUT_MS = 35_000
/** The server lists at most MAX_REPOS repos, as fetchCommits does. */
export const MAX_PUBLIC_REPOS = MAX_REPOS
/** A repo's pages of 100. */
export const MAX_REPO_COMMITS = MAX_PAGES_PER_REPO * 100
/** MAX_COMMITS, plus the history queries still in flight when it is reached. */
export const MAX_TOTAL_COMMITS = MAX_COMMITS + CONCURRENT_QUERIES * REPOS_PER_QUERY * 100

const HEADLINE_MAX = 120
const LANGUAGES_MAX = 10
/** `owner/name`, loosely (old accounts break today's login rule). */
const NAME_WITH_OWNER = /^[\w.-]{1,39}\/[\w.-]{1,100}$/
/** A key for counting a commit once (GitHub's are 40 hex digits). */
const OID = /^[A-Za-z0-9]{1,64}$/

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0
const isShortText = (v: unknown, max: number): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= max

function parseRepo(value: unknown): RepoMeta | null {
  if (!isRecord(value)) return null
  const { id, nameWithOwner, isPrivate, createdAt, languages } = value
  if (!isShortText(id, 256) || !isShortText(createdAt, 64)) return null
  if (typeof nameWithOwner !== 'string' || !NAME_WITH_OWNER.test(nameWithOwner)) return null
  if (typeof isPrivate !== 'boolean') return null
  if (!isRecord(languages) || !Array.isArray(languages.edges)) return null
  const edges: { size: number; node: { name: string } }[] = []
  for (const e of languages.edges.slice(0, LANGUAGES_MAX)) {
    if (!isRecord(e) || !isCount(e.size) || !isRecord(e.node) || !isShortText(e.node.name, 100))
      return null
    edges.push({ size: e.size, node: { name: e.node.name } })
  }
  return { id, nameWithOwner, isPrivate, createdAt, languages: { edges } }
}

function parseCommit(value: unknown): CommitNode | null {
  if (!isRecord(value)) return null
  const { oid, author, additions, deletions, messageHeadline, parents } = value
  if (typeof oid !== 'string' || !OID.test(oid)) return null
  if (!isRecord(author) || !isShortText(author.date, 64)) return null
  if (!isCount(additions) || !isCount(deletions)) return null
  if (typeof messageHeadline !== 'string') return null
  if (!isRecord(parents) || !isCount(parents.totalCount)) return null
  return {
    oid,
    author: { date: author.date },
    additions,
    deletions,
    messageHeadline: messageHeadline.slice(0, HEADLINE_MAX),
    parents: { totalCount: parents.totalCount },
  }
}

/**
 * Check a 200 body against PublicCommits and the login and year asked for. Returns a clean copy
 * (only known fields) or null. Lists past the server's own bounds are cut, and the result then
 * says `truncated`; a repo that is not public is left out with its commits.
 */
export function parsePublicCommits(
  body: unknown,
  login: string,
  year: number,
): Omit<PublicCommits, 'kind'> | null {
  if (!isRecord(body)) return null
  if (typeof body.login !== 'string' || !isGithubLogin(body.login)) return null
  if (body.login.toLowerCase() !== login.toLowerCase()) return null
  if (body.year !== year || typeof body.truncated !== 'boolean') return null
  const rawRepos = body.repos
  const rawCommits = body.commits
  if (!Array.isArray(rawRepos) || !Array.isArray(rawCommits)) return null
  if (rawRepos.length !== rawCommits.length) return null
  let truncated = body.truncated || rawRepos.length > MAX_PUBLIC_REPOS
  const repos: RepoMeta[] = []
  const commits: CommitNode[][] = []
  let total = 0
  for (let i = 0; i < Math.min(rawRepos.length, MAX_PUBLIC_REPOS); i++) {
    const repo = parseRepo(rawRepos[i])
    const list: unknown = rawCommits[i]
    if (!repo || !Array.isArray(list)) return null
    if (repo.isPrivate) continue
    const room = Math.min(MAX_REPO_COMMITS, MAX_TOTAL_COMMITS - total)
    if (list.length > room) truncated = true
    const nodes: CommitNode[] = []
    for (const raw of list.slice(0, room)) {
      const commit = parseCommit(raw)
      if (!commit) return null
      nodes.push(commit)
    }
    total += nodes.length
    repos.push(repo)
    commits.push(nodes)
  }
  return { repos, commits, truncated }
}

function retryAfter(res: Response): number | null {
  const v = res.headers.get('retry-after')
  if (v === null || !/^\d{1,6}$/.test(v)) return null
  return Number(v)
}

/**
 * Read a login's public commits of `year` from `base`. Never throws: a timeout, a network failure
 * and an answer that does not validate all come back as `unavailable`, except that an aborted
 * request rejects with the abort so a newer one can take over. The server may take up to 25 s.
 */
export async function fetchPublicCommits(
  base: string,
  login: string,
  options: { signal?: AbortSignal; fetch?: FetchLike; year?: number } = {},
): Promise<PublicCommitsResult> {
  if (!isGithubLogin(login)) return { kind: 'not-found' }
  const year = options.year ?? UNWRAPPED_YEAR
  const api = createApiClient(base, {
    timeoutMs: PUBLIC_COMMITS_TIMEOUT_MS,
    ...(options.fetch ? { fetch: options.fetch } : {}),
  })
  let result
  try {
    result = await api.GET('/v1/github/users/{login}/commits', {
      params: { path: { login }, query: { year } },
      ...(options.signal ? { signal: options.signal } : {}),
    })
  } catch (cause) {
    // Network failure, timeout or a body that is not JSON; an abort belongs to the caller.
    if (options.signal?.aborted) throw cause
    return { kind: 'unavailable', retryAfter: null }
  }
  const res = result.response
  if (res.status === 404 || res.status === 400) return { kind: 'not-found' }
  if (!res.ok) return { kind: 'unavailable', retryAfter: retryAfter(res) }
  const parsed = parsePublicCommits(result.data, login, year)
  return parsed ? { kind: 'ok', ...parsed } : { kind: 'unavailable', retryAfter: null }
}

/**
 * The git module from public commits, as after OAuth: `snapshot.git = gitFromPublicCommits(r)`.
 * Undefined when the year has no commit (the stories then fall back to local git).
 */
export function gitFromPublicCommits(
  result: PublicCommits,
  year: number = UNWRAPPED_YEAR,
): GitHubGit | undefined {
  return gitFromCommits(result.repos, result.commits, year) ?? undefined
}
