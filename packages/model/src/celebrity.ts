// Celebrity match (story 1.10, card A). G2 contract, mean-impute, plus the G3 hubness bias:
// - celebrity z-scores use the list's own per-feature mean and standard deviation over the
//   known scores; a null score counts as z = 0;
// - the user vector always has all six features (a null user feature, i.e. collab without
//   GitHub, is z = 0 too); cosine over all six dimensions;
// - ranked by score = cosine + CELEBRITY_BIAS (calibration.ts), ties by celebrity id ascending;
//   the displayed similarity maps the same score, so display order always follows rank;
// - reasons: features known for the celebrity with z(u,j)·z(c,j) > 0, top two by contribution.

import { GitKey, type Payload } from '@unwrapped/codec'

import {
  CELEBRITY_BIAS,
  SCORE_CUTS,
  THRESHOLDS,
  USER_FEATURE_STATS,
  Z_CLAMP,
  similarityPermille,
} from './calibration'
import { celebrities, type Celebrity } from './data'
import { missing, ok } from './section'
import {
  CELEBRITY_FEATURES,
  type CelebrityFeature,
  type CelebrityMatch,
  type CelebrityMatchVM,
  type CelebrityReason,
  type FeatureScore,
  type FeatureScores,
  type GitHubSnapshot,
  type Section,
} from './types'
import { clamp } from './util'

type Vec = number[]

/** Per-feature mean and population standard deviation over a celebrity list's known scores. */
export function celebrityStats(list: readonly Celebrity[]): { mean: Vec; std: Vec } {
  const mean: Vec = []
  const std: Vec = []
  for (const f of CELEBRITY_FEATURES) {
    const xs = list.flatMap((c) => (c.scores[f] === null ? [] : [c.scores[f]]))
    const m = xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0
    const v = xs.length ? xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length : 0
    mean.push(m)
    std.push(Math.sqrt(v))
  }
  return { mean, std }
}

export function celebrityZ(c: Celebrity, stats: { mean: Vec; std: Vec }): (number | null)[] {
  return CELEBRITY_FEATURES.map((f, j) => {
    const x = c.scores[f]
    if (x === null) return null
    const s = stats.std[j]!
    return s > 0 ? (x - stats.mean[j]!) / s : 0
  })
}

/** User raw features (data-matrix 〈名人配對〉). */
export function userRaw(
  p: Payload,
  gh: GitHubSnapshot | null,
): Record<CelebrityFeature, number | null> {
  const git = p[1]!
  const commits = git[GitKey.commits]
  return {
    night: git[GitKey.lateNight],
    burst: git[GitKey.burstiness],
    volume: commits,
    iterate: commits > 0 ? (git[GitKey.fixes] + git[GitKey.reverts]) / commits : 0,
    breadth: git[GitKey.languageEntropy],
    collab: gh ? gh.mergedExternalPullRequests / Math.max(1, gh.pullRequests) : null,
  }
}

export function userZ(
  raw: Record<CelebrityFeature, number | null>,
): Record<CelebrityFeature, number | null> {
  const out = {} as Record<CelebrityFeature, number | null>
  for (const f of CELEBRITY_FEATURES) {
    const x = raw[f]
    const s = USER_FEATURE_STATS[f]
    if (x === null || !Number.isFinite(x)) {
      out[f] = null
      continue
    }
    const t = s.transform === 'log10p1' ? Math.log10(1 + Math.max(0, x)) : x
    out[f] = clamp((t - s.mu) / s.sigma, -Z_CLAMP, Z_CLAMP)
  }
  return out
}

export function zToScore(z: number | null): FeatureScore {
  if (z === null) return null
  let s = 1
  for (const cut of SCORE_CUTS) if (z >= cut) s++
  return s as FeatureScore
}

function cosine(u: Vec, c: Vec): number {
  let dot = 0
  let uu = 0
  let cc = 0
  for (let j = 0; j < u.length; j++) {
    dot += u[j]! * c[j]!
    uu += u[j]! ** 2
    cc += c[j]! ** 2
  }
  return uu > 0 && cc > 0 ? dot / Math.sqrt(uu * cc) : 0
}

/**
 * Rank celebrities for a user z-vector (null = z 0) by score = cosine + bias (CELEBRITY_BIAS,
 * hubness correction), ties by id. Pure; exported for the distribution report.
 */
export function rankCelebrities(
  zu: readonly (number | null)[],
  list: readonly Celebrity[] = celebrities,
  stats = celebrityStats(list),
  bias: Readonly<Record<string, number>> = CELEBRITY_BIAS,
): { celebrity: Celebrity; cosine: number; score: number; zc: (number | null)[] }[] {
  const u = zu.map((z) => z ?? 0)
  return list
    .map((celebrity) => {
      const zc = celebrityZ(celebrity, stats)
      const cos = cosine(
        u,
        zc.map((z) => z ?? 0),
      )
      return { celebrity, zc, cosine: cos, score: cos + (bias[celebrity.id] ?? 0) }
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        (a.celebrity.id < b.celebrity.id ? -1 : a.celebrity.id > b.celebrity.id ? 1 : 0),
    )
}

export function reasonsFor(
  zu: readonly (number | null)[],
  zc: readonly (number | null)[],
): CelebrityReason[] {
  const out: CelebrityReason[] = []
  CELEBRITY_FEATURES.forEach((feature, j) => {
    const c = zc[j]
    const u = zu[j] ?? 0
    if (c === null || c === undefined) return
    const contribution = u * c
    if (contribution > 0) out.push({ feature, direction: u > 0 ? 'high' : 'low', contribution })
  })
  return out.sort((a, b) => b.contribution - a.contribution).slice(0, 2)
}

export function celebrityMatch(p: Payload, gh: GitHubSnapshot | null): Section<CelebrityMatchVM> {
  const git = p[1]
  if (!git) return missing('module-off')
  if (git[GitKey.commits] < THRESHOLDS.minCommitsPersona) return missing('too-little-data')
  const raw = userRaw(p, gh)
  const z = userZ(raw)
  const scores = Object.fromEntries(
    CELEBRITY_FEATURES.map((f) => [f, zToScore(z[f])]),
  ) as FeatureScores
  const zu = CELEBRITY_FEATURES.map((f) => z[f])
  const matches: CelebrityMatch[] = rankCelebrities(zu)
    .slice(0, 3)
    .map(({ celebrity: c, score, zc }) => ({
      celebrityId: c.id,
      name: c.name,
      discipline: c.discipline,
      era: c.era,
      anecdote: c.anecdote,
      similarity: similarityPermille(score),
      reasons: reasonsFor(zu, zc),
      anecdoteId: c.id,
    }))
  return ok({ raw, scores, matches })
}
