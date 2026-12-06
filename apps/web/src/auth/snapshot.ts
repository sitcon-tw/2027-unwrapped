// GitHub GraphQL -> GitHubSnapshot. The token is only passed in; it is never stored here and
// never appears in the snapshot.

import { type GitHubSnapshot, UNWRAPPED_YEAR } from '@unwrapped/model'

import { type FetchLike, guardedFetch } from '../api/client'

export const GITHUB_GRAPHQL = 'https://api.github.com/graphql'
export const GITHUB_EMAILS = 'https://api.github.com/user/emails'
const TIMEOUT_MS = 15_000
/** contributionsCollection only spans one year, so each past year is one alias. */
const MAX_YEARS = 25

/** Everything that does not depend on the login or the list of years. */
export const SNAPSHOT_QUERY = /* GraphQL */ `
  query UnwrappedSnapshot($from: DateTime!, $to: DateTime!) {
    viewer {
      login
      name
      avatarUrl
      databaseId
      contributionsCollection(from: $from, to: $to) {
        contributionYears
        totalPullRequestContributions
        totalPullRequestReviewContributions
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
            }
          }
        }
      }
      firstRepo: repositories(
        first: 1
        ownerAffiliations: [OWNER]
        orderBy: { field: CREATED_AT, direction: ASC }
      ) {
        nodes {
          createdAt
        }
      }
      repositories(
        first: 100
        ownerAffiliations: [OWNER, COLLABORATOR, ORGANIZATION_MEMBER]
        orderBy: { field: PUSHED_AT, direction: DESC }
      ) {
        nodes {
          nameWithOwner
        }
      }
      repositoriesContributedTo(
        first: 100
        includeUserRepositories: false
        contributionTypes: [COMMIT, PULL_REQUEST, REPOSITORY]
        orderBy: { field: PUSHED_AT, direction: DESC }
      ) {
        nodes {
          nameWithOwner
        }
      }
    }
  }
`

/** Per-year totals and the external-PR counts, which need the login and the year list. */
export function followUpQuery(years: number[]): string {
  const aliases = years
    .map(
      (y) =>
        `y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${y}-12-31T23:59:59Z") { contributionCalendar { totalContributions } commitContributionsByRepository(maxRepositories: 25) { repository { nameWithOwner primaryLanguage { name } } contributions { totalCount } } }`,
    )
    .join('\n      ')
  return /* GraphQL */ `
  query UnwrappedFollowUp($external: String!, $externalMerged: String!) {
    viewer {
      ${aliases}
    }
    external: search(type: ISSUE, query: $external, first: 1) { issueCount }
    externalMerged: search(type: ISSUE, query: $externalMerged, first: 1) { issueCount }
  }
`
}

// ---------------------------------------------------------------------------
// Response shapes (only the fields we ask for)

interface Nodes<T> {
  nodes: (T | null)[] | null
}

export interface SnapshotResponse {
  viewer: {
    login: string
    name: string | null
    avatarUrl: string
    databaseId: number | null
    contributionsCollection: {
      contributionYears: number[]
      totalPullRequestContributions: number
      totalPullRequestReviewContributions: number
      contributionCalendar: {
        totalContributions: number
        weeks: { contributionDays: { date: string; contributionCount: number }[] }[]
      }
    }
    firstRepo: Nodes<{ createdAt: string }>
    repositories: Nodes<{ nameWithOwner: string }>
    repositoriesContributedTo: Nodes<{ nameWithOwner: string }>
  }
}

export interface RepoContributions {
  repository: { nameWithOwner: string; primaryLanguage: { name: string } | null } | null
  contributions: { totalCount: number }
}

export interface FollowUpResponse {
  viewer: Record<
    string,
    | {
        contributionCalendar: { totalContributions: number }
        /** Absent in recordings made before story 1.3/1.9 used it. */
        commitContributionsByRepository?: RepoContributions[]
      }
    | undefined
  >
  external: { issueCount: number }
  externalMerged: { issueCount: number }
}

export interface EmailEntry {
  email: string
  primary: boolean
  verified: boolean
}

export interface RecordedGitHub {
  snapshot: SnapshotResponse
  followUp: FollowUpResponse
  /** null when /user/emails failed (e.g. scope not granted). */
  emails: EmailEntry[] | null
}

// ---------------------------------------------------------------------------
// Pure conversion

function yearsToQuery(years: number[], year: number): number[] {
  return [...new Set(years)]
    .filter((y) => Number.isInteger(y) && y >= 2008 && y <= year)
    .sort((a, b) => b - a)
    .slice(0, MAX_YEARS)
}

export function noreplyEmail(login: string, databaseId: number | null): string {
  return databaseId === null
    ? `${login}@users.noreply.github.com`
    : `${databaseId}+${login}@users.noreply.github.com`
}

function orderEmails(entries: EmailEntry[] | null, noreply: string): string[] {
  const verified = (entries ?? [])
    .filter((e) => e.verified && typeof e.email === 'string')
    .sort((a, b) => Number(b.primary) - Number(a.primary))
    .map((e) => e.email)
  const unique = [...new Set(verified)]
  if (!unique.some((e) => e.toLowerCase().endsWith('@users.noreply.github.com')))
    unique.push(noreply)
  return unique
}

/** Per-year top repo (time machine) and each language's first year (story 1.3). */
function repoHistory(
  followUp: FollowUpResponse,
  contributionYears: number[],
  year: number,
): Pick<GitHubSnapshot, 'yearTopRepos' | 'languageFirstYear'> {
  const yearTopRepos: NonNullable<GitHubSnapshot['yearTopRepos']> = []
  const firstYear = new Map<string, number>()
  for (const y of yearsToQuery(contributionYears, year).sort((a, b) => a - b)) {
    const repos = followUp.viewer[`y${y}`]?.commitContributionsByRepository
    if (!repos) continue
    let best: { nameWithOwner: string; commits: number } | null = null
    for (const r of repos) {
      if (!r.repository) continue
      const commits = r.contributions.totalCount
      if (commits > 0 && (!best || commits > best.commits))
        best = { nameWithOwner: r.repository.nameWithOwner, commits }
      const lang = r.repository.primaryLanguage?.name
      if (lang && commits > 0 && !firstYear.has(lang)) firstYear.set(lang, y)
    }
    if (best) yearTopRepos.push({ year: y, ...best })
  }
  return {
    yearTopRepos,
    languageFirstYear: [...firstYear].map(([name, y]) => ({ name, year: y })),
  }
}

/** Build the snapshot from the three recorded responses. */
export function toGitHubSnapshot(
  rec: RecordedGitHub,
  year: number = UNWRAPPED_YEAR,
  now: Date = new Date(),
): GitHubSnapshot {
  const v = rec.snapshot.viewer
  const cc = v.contributionsCollection
  const prefix = `${year}-`
  const days = cc.contributionCalendar.weeks
    .flatMap((w) => w.contributionDays)
    .filter((d) => d.date.startsWith(prefix))
    .sort((a, b) => a.date.localeCompare(b.date))
  const counts = days.map((d) => d.contributionCount)
  const contributionYears = [...cc.contributionYears].sort((a, b) => b - a)
  const contributionsByYear = yearsToQuery(contributionYears, year)
    .map((y) => ({
      year: y,
      total: rec.followUp.viewer[`y${y}`]?.contributionCalendar.totalContributions,
    }))
    .filter((e): e is { year: number; total: number } => typeof e.total === 'number')
    .sort((a, b) => a.year - b.year)
  const { yearTopRepos, languageFirstYear } = repoHistory(rec.followUp, contributionYears, year)
  const firstCreated = v.firstRepo.nodes?.[0]?.createdAt
  const repoNames = [
    ...(v.repositories.nodes ?? []),
    ...(v.repositoriesContributedTo.nodes ?? []),
  ].flatMap((n) => (n ? [n.nameWithOwner] : []))
  return {
    login: v.login,
    name: v.name || null,
    avatarUrl: v.avatarUrl,
    emails: orderEmails(rec.emails, noreplyEmail(v.login, v.databaseId)),
    year,
    calendar: { firstDay: days[0]?.date ?? `${year}-01-01`, counts },
    totalContributions: counts.reduce((a, b) => a + b, 0),
    contributionYears,
    contributionsByYear,
    firstRepoYear: firstCreated ? new Date(firstCreated).getUTCFullYear() : null,
    pullRequests: cc.totalPullRequestContributions,
    reviews: cc.totalPullRequestReviewContributions,
    externalPullRequests: rec.followUp.external.issueCount,
    mergedExternalPullRequests: rec.followUp.externalMerged.issueCount,
    publicRepos: [...new Set(repoNames)].map((nameWithOwner) => ({ nameWithOwner })),
    yearTopRepos,
    languageFirstYear,
    fetchedAt: now.toISOString(),
  }
}

// ---------------------------------------------------------------------------
// Network

export class GitHubApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
    this.name = 'GitHubApiError'
  }
}

function githubRequest(url: string, token: string, body?: unknown): Request {
  return new Request(url, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      authorization: `bearer ${token}`,
      accept: 'application/vnd.github+json',
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body: body === undefined ? null : JSON.stringify(body),
  })
}

async function graphql<T>(
  fetchImpl: FetchLike,
  token: string,
  query: string,
  variables: Record<string, unknown>,
): Promise<T> {
  const res = await fetchImpl(githubRequest(GITHUB_GRAPHQL, token, { query, variables }))
  if (!res.ok) throw new GitHubApiError(`GitHub GraphQL ${res.status}`, res.status)
  const json = (await res.json()) as { data?: T; errors?: { message?: string }[] }
  if (json.errors?.length || !json.data) {
    throw new GitHubApiError(
      `GitHub GraphQL: ${json.errors?.[0]?.message ?? 'no data'}`,
      res.status,
    )
  }
  return json.data
}

async function emails(fetchImpl: FetchLike, token: string): Promise<EmailEntry[] | null> {
  try {
    const res = await fetchImpl(githubRequest(GITHUB_EMAILS, token))
    if (!res.ok) return null
    const json = (await res.json()) as unknown
    return Array.isArray(json) ? (json as EmailEntry[]) : null
  } catch {
    return null
  }
}

/** Query GitHub with a short-lived token and build the snapshot. */
export async function fetchGitHubSnapshot(
  token: string,
  options: { fetch?: FetchLike; year?: number; now?: Date } = {},
): Promise<GitHubSnapshot> {
  const year = options.year ?? UNWRAPPED_YEAR
  const fetchImpl = guardedFetch(TIMEOUT_MS, options.fetch)
  const [snapshot, emailList] = await Promise.all([
    graphql<SnapshotResponse>(fetchImpl, token, SNAPSHOT_QUERY, {
      from: `${year}-01-01T00:00:00Z`,
      to: `${year}-12-31T23:59:59Z`,
    }),
    emails(fetchImpl, token),
  ])
  const login = snapshot.viewer.login
  if (!/^[A-Za-z0-9-]{1,39}$/.test(login)) throw new GitHubApiError('Unexpected login', 200)
  const external = `is:pr author:${login} -user:${login} created:${year}-01-01..${year}-12-31`
  const followUp = await graphql<FollowUpResponse>(
    fetchImpl,
    token,
    followUpQuery(yearsToQuery(snapshot.viewer.contributionsCollection.contributionYears, year)),
    { external, externalMerged: `${external} is:merged` },
  )
  return toGitHubSnapshot({ snapshot, followUp, emails: emailList }, year, options.now)
}
