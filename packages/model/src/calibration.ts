// Every tunable number of the view-model in one place. Values whose comment says "calibrated
// (synthetic, 2026-12-05)" come from D1 (G3, docs/calibration/report.md); PROVISIONAL marks the
// rest that are still a reasoned first guess (DAYTIME_HOURS, SCORE_CUTS). Story skip thresholds
// come from docs/design/storyboard.md (G1); place, relationship and persona rules live in the
// A4a data tables in packages/content/data and are read from there, not copied here.

import type { CelebrityFeature } from './types'

export const PROVISIONAL = true as const

/** Story skip thresholds (storyboard G1, data-matrix §2). Not provisional: approved design. */
export const THRESHOLDS = {
  /** 1.2: commits (or GitHub contributions) below this -> too-little-data. */
  minCommitsYear: 1,
  /** 1.2 month guess: months with any activity below this -> too-little-data. */
  minActiveMonths: 3,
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
 * Celebrity match: reference-population mean and standard deviation of each user feature, in the
 * feature's raw unit after `transform`. A user's z-score is (transform(raw) - mu) / sigma, clamped
 * to ±Z_CLAMP. Status: calibrated (synthetic, 2026-12-05). Mean and sample standard deviation over
 * 2618 synthetic users whose story 1.10 plays (commits >= minCommitsPersona); see
 * docs/calibration/report.md.
 */
export const USER_FEATURE_STATS: Record<
  CelebrityFeature,
  { mu: number; sigma: number; transform: 'identity' | 'log10p1' }
> = {
  /** git 10, permille of commits 00:00-05:59. */
  night: { mu: 142, sigma: 104, transform: 'identity' },
  /** git 11, burstiness -1000..1000. */
  burst: { mu: 394, sigma: 246, transform: 'identity' },
  /** git 0 commits, on log10(1 + x): mu ≈ 177 commits, one sigma ≈ ×2.9 */
  volume: { mu: 2.25, sigma: 0.46, transform: 'log10p1' },
  /** (git 12 + git 13) / git 0. */
  iterate: { mu: 0.15, sigma: 0.075, transform: 'identity' },
  /** git 9, language entropy in millibits. */
  breadth: { mu: 1303, sigma: 565, transform: 'identity' },
  /** merged external PRs / max(1, PRs). */
  collab: { mu: 0.132, sigma: 0.179, transform: 'identity' },
}

export const Z_CLAMP = 3

/**
 * z cut points for the user's five-level score (display only; matching uses the continuous z).
 * ±0.253 and ±0.842 are the normal quintiles, so a reference population spreads evenly 1..5.
 * PROVISIONAL.
 */
export const SCORE_CUTS = [-0.842, -0.253, 0.253, 0.842] as const

/**
 * Piecewise-linear map through `anchors` ([x, y] pairs, x strictly increasing). x is clamped to
 * the first and last anchor. Pure helper for similarityPermille and the calibration tool.
 */
export function piecewiseLinear(
  anchors: readonly (readonly [number, number])[],
  x: number,
): number {
  const first = anchors[0]!
  const last = anchors[anchors.length - 1]!
  if (x <= first[0]) return first[1]
  for (let i = 1; i < anchors.length; i++) {
    const [x1, y1] = anchors[i]!
    if (x <= x1) {
      const [x0, y0] = anchors[i - 1]!
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)
    }
  }
  return last[1]
}

/**
 * Match score (cosine + CELEBRITY_BIAS, -1..1 after clamping) to the "風格相似度" permille on the card,
 * piecewise linear through these [score, permille] anchors. Rank and display use the same score, so
 * the three cards always read in descending order. Status: calibrated (synthetic, 2026-12-05): the
 * top-1 score percentiles p5 / p50 / p95 of 2618 synthetic users map to 600 / 800 / 950 permille
 * (docs/calibration/report.md).
 */
export const SIMILARITY_ANCHORS: readonly (readonly [score: number, permille: number])[] = [
  [-1, 0],
  [0.613, 600],
  [0.814, 800],
  [0.969, 950],
  [1, 1000],
]

/** Score to permille through SIMILARITY_ANCHORS; NaN -> 0. */
export function similarityPermille(score: number): number {
  if (!Number.isFinite(score)) return 0
  const s = Math.min(1, Math.max(-1, score))
  return Math.min(1000, Math.max(0, Math.round(piecewiseLinear(SIMILARITY_ANCHORS, s))))
}

/** Largest |CELEBRITY_BIAS| allowed (G3 condition: no celebrity pushed onto clear mismatches). */
export const CELEBRITY_BIAS_BOUND = 0.08

/**
 * Per-celebrity additive offset on the cosine, for ranking and display (hubness correction: in six
 * dimensions a few profiles would otherwise win far more often than others). Celebrities not listed
 * get 0. Reasons still use the raw per-feature z contributions. Status: calibrated (synthetic,
 * 2026-12-05): fitted by tools/calibrate on 2618 synthetic users so that top-1 shares even out,
 * |bias| <= CELEBRITY_BIAS_BOUND (docs/calibration/report.md).
 */
export const CELEBRITY_BIAS: Readonly<Record<string, number>> = {
  'ada-lovelace': 0.072,
  'alan-turing': 0.08,
  'albert-einstein': -0.035,
  'andrew-tridgell': 0.075,
  'ang-lee': 0.08,
  'charles-darwin': 0.044,
  'chien-shiung-wu': 0.026,
  'clara-schumann': 0.08,
  'donald-knuth': 0.08,
  'el-anatsui': 0.08,
  'franz-kafka': -0.08,
  'georgia-okeeffe': 0.003,
  'grace-hopper': 0.08,
  'haruki-murakami': 0.041,
  'honore-de-balzac': 0.037,
  'jorge-luis-borges': 0.08,
  'ju-ming': 0.079,
  'katherine-johnson': 0.08,
  'katherine-mansfield': -0.052,
  'katsushika-hokusai': -0.017,
  'lea-salonga': 0.08,
  'leonardo-da-vinci': 0.08,
  'lin-hwai-min': 0.08,
  'linus-torvalds': 0.08,
  'ludwig-van-beethoven': 0.074,
  'margaret-hamilton': -0.005,
  'marie-curie': 0.076,
  'maryam-mirzakhani': 0.08,
  'murasaki-shikibu': 0.023,
  'naguib-mahfouz': 0.043,
  'rosalind-franklin': 0.019,
  'ryuichi-sakamoto': 0.075,
  sanmao: 0.015,
  'shigeru-miyamoto': 0.08,
  'srinivasa-ramanujan': 0.08,
  'toni-morrison': 0.053,
  'tu-youyou': 0.063,
  'vincent-van-gogh': 0.08,
  'virginia-woolf': 0.009,
  'wolfgang-amadeus-mozart': 0.023,
  'yayoi-kusama': 0.029,
  'yukihiro-matsumoto': -0.029,
}

/** 3.3: call to action switches from CFP to tickets after 2027-01-15 23:59 Asia/Taipei. */
export const CFP_DEADLINE_MS = Date.parse('2027-01-16T00:00:00+08:00')
