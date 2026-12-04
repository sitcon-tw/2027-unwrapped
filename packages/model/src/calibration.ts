// Every tunable number of the view-model in one place. PROVISIONAL means "a reasoned first
// guess": D1 replaces these with values calibrated on play-test data. Story skip thresholds
// come from docs/design/storyboard.md (G1); place, relationship and persona rules live in the
// A4a data tables in packages/content/data and are read from there, not copied here.

import type { CelebrityFeature } from './types'

export const PROVISIONAL = true as const

/** Story skip thresholds (storyboard G1, data-matrix §2). Not provisional: approved design. */
export const THRESHOLDS = {
  /** 1.2: commits (or GitHub contributions) below this -> too-little-data. */
  minCommitsYear: 1,
  /** 1.4: scored tools + languages below this -> too-little-data (tech-birth-years.json minItems). */
  minTechItems: 3,
  /** 1.5, 1.10: commits below this -> too-little-data. */
  minCommitsPersona: 30,
  /** 1.7: distinct commands below this -> too-little-data. */
  minDistinctCommands: 4,
  /** 1.7: typo shown only from this many occurrences. */
  minTypoCount: 3,
  /** 1.3: at most this many planets. */
  maxPlanets: 8,
  /** 1.3: babel fish badge from this many languages. */
  babelFishLanguages: 5,
  /** 2.2: non-OTHER angry messages below this -> too-little-data. */
  minAngry: 10,
  /** 2.2: peak ring and sentence only when the ratio reaches this. */
  minPeakRatio: 1.5,
  /** 2.2: longest loop shown from this many rounds. */
  minLoop: 4,
  /** 2.3: sampled sessions below this -> too-little-data. */
  minCollabSessions: 5,
  /** 2.5: transcript messages below this -> too-little-data (mbti.json minMessages). */
  minPersonaMessages: 30,
  /** "第 42 個": shown only when it exists. */
  easterEgg: 42,
} as const

/**
 * 2.2: "白天" for the anger-rate comparison, local hours [from, to). B3's definition per the
 * data-matrix: 10:00-17:59. PROVISIONAL.
 */
export const DAYTIME_HOURS = { from: 10, to: 18 } as const

/**
 * Celebrity match: reference-population mean and standard deviation of each user feature, in
 * the feature's raw unit after `transform`. A user's z-score is (transform(raw) - mu) / sigma,
 * clamped to ±Z_CLAMP. PROVISIONAL: picked from the fixture and PLAN examples; D1 replaces them
 * with the play-test medians and spreads.
 */
export const USER_FEATURE_STATS: Record<
  CelebrityFeature,
  { mu: number; sigma: number; transform: 'identity' | 'log10p1' }
> = {
  /** git 10, permille of commits 00:00-05:59. */
  night: { mu: 120, sigma: 120, transform: 'identity' },
  /** git 11, burstiness -1000..1000. */
  burst: { mu: 300, sigma: 250, transform: 'identity' },
  /** git 0 commits, on log10(1 + x): mu ≈ 200 commits, one sigma ≈ ×3.2. */
  volume: { mu: 2.3, sigma: 0.5, transform: 'log10p1' },
  /** (git 12 + git 13) / git 0. */
  iterate: { mu: 0.12, sigma: 0.08, transform: 'identity' },
  /** git 9, language entropy in millibits. */
  breadth: { mu: 1500, sigma: 700, transform: 'identity' },
  /** merged external PRs / max(1, PRs). */
  collab: { mu: 0.15, sigma: 0.2, transform: 'identity' },
}

export const Z_CLAMP = 3

/**
 * z cut points for the user's five-level score (display only; matching uses the continuous z).
 * ±0.253 and ±0.842 are the normal quintiles, so a reference population spreads evenly 1..5.
 * PROVISIONAL.
 */
export const SCORE_CUTS = [-0.842, -0.253, 0.253, 0.842] as const

/**
 * Cosine (-1..1) to the "風格相似度" permille on the card. Linear: 0 -> 500‰, 1 -> 1000‰.
 * PROVISIONAL until D1 looks at the play-test spread of top-1 cosines.
 */
export function similarityPermille(cosine: number): number {
  if (!Number.isFinite(cosine)) return 0
  return Math.min(1000, Math.max(0, Math.round(500 + 500 * cosine)))
}

/** 3.3: call to action switches from CFP to tickets after 2027-01-15 23:59 Asia/Taipei. */
export const CFP_DEADLINE_MS = Date.parse('2027-01-16T00:00:00+08:00')
