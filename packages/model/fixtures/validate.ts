// Fixture validators. The payload validator is the codec's schema step (`validatePayloadV1`
// in @unwrapped/codec), re-exported under the name the fixture tests use, so there is only one
// payload validator in the repo. Quiz and GitHub snapshots are not codec payloads; their
// small validators stay here.

import { validatePayloadV1, type Issue } from '@unwrapped/codec'

export type { Issue }

/** Validate a payload in JSON representation. Returns an empty list when valid. */
export const validatePayloadJson: (value: unknown) => Issue[] = validatePayloadV1

const fail = (out: Issue[], path: string, message: string): void => {
  out.push({ path, message })
}
const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0)
const graphemes = (s: string): number =>
  [...new Intl.Segmenter('zh-Hant', { granularity: 'grapheme' }).segment(s)].length

/** Validate a QuizResult object. */
export function validateQuizJson(value: unknown): Issue[] {
  const out: Issue[] = []
  const q = value as {
    votes?: Record<string, number[]>
    type?: string
    question?: unknown
    seed?: unknown
  }
  const axes = [
    ['energy', 'L', 'H'],
    ['detail', 'A', 'D'],
    ['tone', 'M', 'F'],
    ['process', 'I', 'J'],
  ] as const
  if (typeof q !== 'object' || q === null) return [{ path: '', message: 'expected object' }]
  let expected = ''
  for (const [axis, low, high] of axes) {
    const v = q.votes?.[axis]
    if (
      !Array.isArray(v) ||
      v.length !== 2 ||
      v.some((n) => !Number.isInteger(n) || n < 0) ||
      sum(v) !== 3
    ) {
      fail(out, `/votes/${axis}`, 'expected [low, high] summing to 3')
      continue
    }
    expected += (v[1] ?? 0) > (v[0] ?? 0) ? high : low
  }
  if (q.type !== expected) fail(out, '/type', `type ${q.type} does not match votes (${expected})`)
  if (q.question !== null && (typeof q.question !== 'string' || graphemes(q.question) > 80))
    fail(out, '/question', 'question must be null or <= 80 graphemes')
  if (!Number.isInteger(q.seed)) fail(out, '/seed', 'seed must be an integer')
  return out
}

/** Validate a GitHubSnapshot object. */
export function validateGitHubJson(value: unknown): Issue[] {
  const out: Issue[] = []
  const g = value as Record<string, unknown>
  if (typeof g !== 'object' || g === null) return [{ path: '', message: 'expected object' }]
  // The web never asks GitHub for emails (no `user:email` scope); a fixture must not carry any.
  if ('emails' in g) fail(out, '/emails', 'GitHubSnapshot has no emails')
  for (const k of ['login', 'avatarUrl', 'fetchedAt'])
    if (typeof g[k] !== 'string' || g[k].length === 0)
      fail(out, `/${k}`, 'expected non-empty string')
  if (g.name !== null && typeof g.name !== 'string') fail(out, '/name', 'expected string or null')
  if (g.year !== 2026) fail(out, '/year', 'expected 2026')
  const cal = g.calendar as { firstDay?: unknown; counts?: unknown } | undefined
  if (
    !cal ||
    typeof cal.firstDay !== 'string' ||
    !Array.isArray(cal.counts) ||
    cal.counts.length < 365 ||
    cal.counts.length > 366
  )
    fail(out, '/calendar', 'expected {firstDay, counts[365..366]}')
  else if (sum(cal.counts as number[]) !== g.totalContributions)
    fail(out, '/totalContributions', 'must equal sum of calendar')
  for (const k of ['pullRequests', 'reviews', 'externalPullRequests', 'mergedExternalPullRequests'])
    if (!Number.isInteger(g[k]) || (g[k] as number) < 0) fail(out, `/${k}`, 'expected uint')
  if ((g.mergedExternalPullRequests as number) > (g.externalPullRequests as number))
    fail(out, '/mergedExternalPullRequests', 'merged > opened')
  if (g.firstRepoYear !== null && !Number.isInteger(g.firstRepoYear))
    fail(out, '/firstRepoYear', 'expected int or null')
  if (!Array.isArray(g.contributionYears)) fail(out, '/contributionYears', 'expected array')
  if (!Array.isArray(g.contributionsByYear)) fail(out, '/contributionsByYear', 'expected array')
  const repos = g.publicRepos as { nameWithOwner?: unknown }[]
  if (
    !Array.isArray(repos) ||
    repos.some(
      (r) => typeof r.nameWithOwner !== 'string' || !/^[\w.-]+\/[\w.-]+$/.test(r.nameWithOwner),
    )
  )
    fail(out, '/publicRepos', 'expected [{nameWithOwner: "owner/name"}]')
  return out
}
