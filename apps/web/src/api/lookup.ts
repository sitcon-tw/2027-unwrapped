// F2 username lookup: `GET /v1/github/users/{login}/snapshot?year=2026` on the SITCON backend,
// which asks GitHub for public data and keeps nothing (U2b). Hand-validated until the generated
// client knows the endpoint; the answer is treated as untrusted and checked field by field.

import { type GitHubSnapshot, UNWRAPPED_YEAR } from '@unwrapped/model'

import { type FetchLike, guardedFetch } from './client'

/** GitHub's login rule: 1–39 letters, digits or single inner hyphens. */
export const GITHUB_LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/

export function isGithubLogin(value: string): boolean {
  return GITHUB_LOGIN.test(value)
}

/** What a typed login turns into: a person, or why there is none. */
export type LookupResult =
  | { kind: 'ok'; snapshot: GitHubSnapshot }
  /** 404: no such account. */
  | { kind: 'not-found' }
  /** 429 or 503 (lookup off, budget spent), a network failure or a bad answer: go on without. */
  | { kind: 'unavailable'; retryAfter: number | null }

const LOOKUP_TIMEOUT_MS = 10_000
/** Only GitHub's own avatar host is drawn; anything else falls back to an initial. */
const AVATAR_HOST = 'avatars.githubusercontent.com'

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0
const isYear = (v: unknown): v is number => isCount(v) && v >= 2008 && v <= 2100
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

/** A GitHub avatar URL we are willing to load, or ''. */
export function safeAvatarUrl(value: unknown): string {
  if (typeof value !== 'string') return ''
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname === AVATAR_HOST && !url.username
      ? url.href
      : ''
  } catch {
    return ''
  }
}

/**
 * Check a 200 body against GitHubSnapshot and the login asked for. Returns a clean copy (only
 * known fields, emails always empty) or null. Display text is length-capped.
 */
export function parseSnapshot(body: unknown, login: string, year: number): GitHubSnapshot | null {
  if (!isRecord(body)) return null
  const b = body
  if (typeof b.login !== 'string' || !isGithubLogin(b.login)) return null
  if (b.login.toLowerCase() !== login.toLowerCase()) return null
  if (b.name !== null && typeof b.name !== 'string') return null
  if (b.year !== year) return null
  const cal = b.calendar
  if (!isRecord(cal) || typeof cal.firstDay !== 'string' || !ISO_DAY.test(cal.firstDay)) return null
  if (!Array.isArray(cal.counts) || cal.counts.length > 366 || !cal.counts.every(isCount))
    return null
  const counts = cal.counts
  if (!isCount(b.totalContributions)) return null
  if (!Array.isArray(b.contributionYears) || !b.contributionYears.every(isYear)) return null
  const byYear = b.contributionsByYear
  if (
    !Array.isArray(byYear) ||
    !byYear.every((e) => isRecord(e) && isYear(e.year) && isCount(e.total))
  )
    return null
  if (b.firstRepoYear !== null && !isYear(b.firstRepoYear)) return null
  for (const k of [
    'pullRequests',
    'reviews',
    'externalPullRequests',
    'mergedExternalPullRequests',
  ] as const) {
    if (!isCount(b[k])) return null
  }
  const repos = b.publicRepos
  if (
    !Array.isArray(repos) ||
    !repos.every((r) => isRecord(r) && typeof r.nameWithOwner === 'string')
  )
    return null
  return {
    login: b.login,
    name: typeof b.name === 'string' ? b.name.slice(0, 64) : null,
    avatarUrl: safeAvatarUrl(b.avatarUrl),
    emails: [],
    year,
    calendar: { firstDay: cal.firstDay, counts },
    totalContributions: b.totalContributions,
    contributionYears: [...b.contributionYears],
    contributionsByYear: (byYear as { year: number; total: number }[]).map((e) => ({
      year: e.year,
      total: e.total,
    })),
    firstRepoYear: b.firstRepoYear,
    pullRequests: b.pullRequests as number,
    reviews: b.reviews as number,
    externalPullRequests: b.externalPullRequests as number,
    mergedExternalPullRequests: b.mergedExternalPullRequests as number,
    publicRepos: (repos as { nameWithOwner: string }[])
      .slice(0, 200)
      .map((r) => ({ nameWithOwner: r.nameWithOwner.slice(0, 140) })),
    fetchedAt: typeof b.fetchedAt === 'string' ? b.fetchedAt : new Date().toISOString(),
  }
}

function retryAfter(res: Response): number | null {
  const v = res.headers.get('retry-after')
  if (v === null || !/^\d{1,6}$/.test(v)) return null
  return Number(v)
}

/**
 * Look a login up on `base`. Never throws: an abort, a timeout, a network failure and an answer
 * that does not validate all come back as `unavailable`, except that an aborted lookup rejects
 * with the abort so a newer one can take over.
 */
export async function lookupGithubUser(
  base: string,
  login: string,
  options: { signal?: AbortSignal; fetch?: FetchLike; year?: number } = {},
): Promise<LookupResult> {
  if (!isGithubLogin(login)) return { kind: 'not-found' }
  const year = options.year ?? UNWRAPPED_YEAR
  const url = `${base}/v1/github/users/${encodeURIComponent(login)}/snapshot?year=${year}`
  const fetchImpl = guardedFetch(LOOKUP_TIMEOUT_MS, options.fetch)
  let res: Response
  try {
    res = await fetchImpl(
      new Request(url, {
        headers: { accept: 'application/json' },
        ...(options.signal ? { signal: options.signal } : {}),
      }),
    )
  } catch (cause) {
    if (options.signal?.aborted) throw cause
    return { kind: 'unavailable', retryAfter: null }
  }
  if (res.status === 404 || res.status === 400) return { kind: 'not-found' }
  if (!res.ok) return { kind: 'unavailable', retryAfter: retryAfter(res) }
  let body: unknown
  try {
    body = await res.json()
  } catch {
    return { kind: 'unavailable', retryAfter: null }
  }
  const snapshot = parseSnapshot(body, login, year)
  return snapshot ? { kind: 'ok', snapshot } : { kind: 'unavailable', retryAfter: null }
}
