// The calibration itself: given decoded payloads, compute the new constants and the checks the
// report prints. Pure apart from reading the workspace tables through ./workspace.

import type { Sample } from './samples.ts'
import { summarize, mean, median, quantile, sd, type Summary } from './stats.ts'
import {
  AgentKey,
  axisPosition,
  transformed,
  CELEBRITY_FEATURES,
  celebrities,
  celebrityStats,
  celebrityZ,
  personaAxes,
  CELEBRITY_BIAS,
  CELEBRITY_BIAS_BOUND,
  piecewiseLinear,
  SIMILARITY_ANCHORS,
  THRESHOLDS,
  USER_FEATURE_STATS,
  userRaw,
  Z_CLAMP,
  type AgentModule,
  type Celebrity,
  type CelebrityFeature,
  type GitHubSnapshot,
  type Payload,
  type PersonaAxisRule,
} from './workspace.ts'

/** A celebrity is "hot" above this top-1 share (PLAN 〈人格系統〉, spec D1). */
export const HOT_SHARE = 0.15
/** A persona type is "concentrated" above twice the uniform share (2/16). */
export const CONCENTRATED_SHARE = 2 / 16
/** Fewer real samples than this: the report says the result is not a calibration. */
export const MIN_REAL_SAMPLES = 30

// ---------------------------------------------------------------- eligibility

/** Story 1.10 plays: git module on and at least minCommitsPersona commits. */
export const celebrityEligible = (p: Payload): boolean =>
  p[1] !== undefined && p[1][0] >= THRESHOLDS.minCommitsPersona

/** Story 2.5 plays from data: agent module on and enough transcript messages. */
export const personaEligible = (p: Payload): p is Payload & { 2: AgentModule } =>
  p[2] !== undefined && p[2][AgentKey.transcriptMessages] >= THRESHOLDS.minPersonaMessages

// ---------------------------------------------------------------- six features

/**
 * GitHub data of a sample, when its folder has one (synthetic users: `.github.json`). SC42
 * strings never carry it; on the site it comes from OAuth. Only the two fields the collab
 * feature reads are present.
 */
const GITHUB = new WeakMap<Payload, GitHubSnapshot>()
export const githubOf = (p: Payload): GitHubSnapshot | null => GITHUB.get(p) ?? null
export function attachGithub(
  p: Payload,
  gh: { pullRequests: number; mergedExternalPullRequests: number },
): void {
  GITHUB.set(p, gh as unknown as GitHubSnapshot)
}

type Stats = Record<
  CelebrityFeature,
  { mu: number; sigma: number; transform: 'identity' | 'log10p1' }
>

export interface FeatureResult {
  feature: CelebrityFeature
  transform: 'identity' | 'log10p1'
  n: number
  provisional: { mu: number; sigma: number }
  /** Mean and sample SD on the transformed scale, rounded for the patch. */
  calibrated: { mu: number; sigma: number }
  median: number
  /** True when the data could not replace the provisional value (n < 2, σ = 0, no source). */
  keptProvisional: boolean
  note: string | null
}

const DECIMALS: Record<CelebrityFeature, number> = {
  night: 0,
  burst: 0,
  volume: 2,
  iterate: 3,
  breadth: 0,
  collab: 3,
}
const round = (x: number, d: number): number => Math.round(x * 10 ** d) / 10 ** d

const transform = (f: CelebrityFeature, x: number): number =>
  USER_FEATURE_STATS[f].transform === 'log10p1' ? Math.log10(1 + Math.max(0, x)) : x

export function featureStats(payloads: readonly Payload[]): FeatureResult[] {
  return CELEBRITY_FEATURES.map((feature) => {
    const prov = USER_FEATURE_STATS[feature]
    const xs = payloads
      .map((p) => userRaw(p, githubOf(p))[feature])
      .filter((x): x is number => x !== null && Number.isFinite(x))
      .map((x) => transform(feature, x))
    const d = DECIMALS[feature]
    const m = mean(xs)
    const s = sd(xs)
    const unit = 10 ** -d
    let note: string | null = null
    if (feature === 'collab' && xs.length < 2)
      note =
        'Needs the GitHub snapshot (OAuth on the site); SC42 strings do not carry it. Kept provisional.'
    else if (xs.length < 2) note = 'Fewer than two samples. Kept provisional.'
    else if (!(s > 0)) note = 'No spread in the sample. Kept provisional.'
    const keep = note !== null
    return {
      feature,
      transform: prov.transform,
      n: xs.length,
      provisional: { mu: prov.mu, sigma: prov.sigma },
      calibrated: keep
        ? { mu: prov.mu, sigma: prov.sigma }
        : { mu: round(m, d), sigma: Math.max(unit, round(s, d)) },
      median: median(xs),
      keptProvisional: keep,
      note,
    }
  })
}

export const statsFrom = (rows: readonly FeatureResult[]): Stats =>
  Object.fromEntries(
    rows.map((r) => [r.feature, { ...r.calibrated, transform: r.transform }]),
  ) as Stats

/** userZ from celebrity.ts with the stats as a parameter. Null (no data) -> 0. */
export function zVector(p: Payload, stats: Stats): number[] {
  const raw = userRaw(p, githubOf(p))
  return CELEBRITY_FEATURES.map((f) => {
    const x = raw[f]
    if (x === null || !Number.isFinite(x)) return 0
    const z = (transform(f, x) - stats[f].mu) / stats[f].sigma
    return Math.min(Z_CLAMP, Math.max(-Z_CLAMP, z))
  })
}

// ---------------------------------------------------------------- celebrity distribution

function cosine(u: readonly number[], c: readonly number[]): number {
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

/** Celebrity z-vectors exactly as the matcher builds them (null -> 0). */
export function celebrityVectors(list: readonly Celebrity[] = celebrities): number[][] {
  const stats = celebrityStats(list)
  return list.map((c) => celebrityZ(c, stats).map((z) => z ?? 0))
}

/** Top-1 share above this fails the G3 check (user decision, 2026-12-05). */
export const MAX_TOP1_SHARE = 0.06
/** Display targets of the similarity mapping: top-1 score percentile -> permille. */
export const SIMILARITY_TARGETS: readonly (readonly [quantile: number, permille: number])[] = [
  [0.05, 600],
  [0.5, 800],
  [0.95, 950],
]

type Bias = Readonly<Record<string, number>>
type Anchors = readonly (readonly [number, number])[]

/** Users x celebrities cosine matrix (celebrity order = `celebrities`). */
function cosines(users: readonly number[][], zc: readonly number[][]): number[][] {
  return users.map((u) => zc.map((c) => cosine(u, c)))
}

/** Same order as rankCelebrities: cosine + bias descending, ties by id ascending. */
function rankRow(cos: readonly number[], bias: readonly number[]): number[] {
  const score = cos.map((c, i) => c + bias[i]!)
  return celebrities
    .map((_, i) => i)
    .sort(
      (a, b) =>
        score[b]! - score[a]! ||
        (celebrities[a]!.id < celebrities[b]!.id
          ? -1
          : celebrities[a]!.id > celebrities[b]!.id
            ? 1
            : 0),
    )
}

const biasVector = (bias: Bias): number[] => celebrities.map((c) => bias[c.id] ?? 0)

export interface CelebrityRow {
  id: string
  name: string
  top1: number
  top3: number
  bias: number
}

export interface CelebrityResult {
  n: number
  rows: CelebrityRow[]
  /** Celebrities above MAX_TOP1_SHARE. */
  hot: { id: string; name: string; share: number }[]
  /** Never anyone's top match. */
  unreachable: string[]
  /** Top-1 share of the most frequent celebrity. */
  maxShare: number
  /** Raw score (cosine + bias) of each user's top match, and its display permille. */
  topScore: Summary
  similarity: Summary
  /** True when for every user the three displayed permilles are non-increasing in rank. */
  displayFollowsRank: boolean
}

export function celebrityDistribution(
  payloads: readonly Payload[],
  stats: Stats,
  bias: Bias,
  anchors: Anchors,
): CelebrityResult {
  const cos = cosines(
    payloads.map((p) => zVector(p, stats)),
    celebrityVectors(),
  )
  const b = biasVector(bias)
  const top1 = celebrities.map(() => 0)
  const top3 = celebrities.map(() => 0)
  const scores: number[] = []
  const sims: number[] = []
  let ordered = true
  const display = (x: number): number =>
    Math.min(1000, Math.max(0, Math.round(piecewiseLinear(anchors, Math.min(1, Math.max(-1, x))))))
  for (const row of cos) {
    const r = rankRow(row, b)
    top1[r[0]!]!++
    for (const i of r.slice(0, 3)) top3[i]!++
    const shown = r.slice(0, 3).map((i) => display(row[i]! + b[i]!))
    if (shown[1]! > shown[0]! || shown[2]! > shown[1]!) ordered = false
    scores.push(row[r[0]!]! + b[r[0]!]!)
    sims.push(shown[0]!)
  }
  const n = cos.length
  const rows = celebrities
    .map((c, i) => ({ id: c.id, name: c.name, top1: top1[i]!, top3: top3[i]!, bias: b[i]! }))
    .sort((x, y) => y.top1 - x.top1 || y.top3 - x.top3 || (x.id < y.id ? -1 : 1))
  return {
    n,
    rows,
    hot: n
      ? rows
          .filter((r) => r.top1 / n > MAX_TOP1_SHARE)
          .map((r) => ({ id: r.id, name: r.name, share: r.top1 / n }))
      : [],
    unreachable: rows.filter((r) => r.top1 === 0).map((r) => r.id),
    maxShare: n ? Math.max(...top1) / n : NaN,
    topScore: summarize(scores),
    similarity: summarize(sims),
    displayFollowsRank: ordered,
  }
}

/** Bias fit: step size on (1/k − share) and number of iterations. */
export const FIT_RATE = 0.25
export const FIT_ITERATIONS = 2000

export interface BiasFit {
  bias: Record<string, number>
  iterations: number
  maxShare: number
  unreachable: number
  /** True when the bound was binding for at least one celebrity. */
  bound: boolean
}

/**
 * Fit CELEBRITY_BIAS: start at 0 and move each celebrity's offset toward the uniform top-1 share
 * (bias += rate × (1/42 − share)), re-centred and clamped to ±CELEBRITY_BIAS_BOUND. Deterministic: no
 * randomness, fixed iterations. Keeps the iterate with the smallest maximum share (then fewest
 * unreachable, then smallest squared deviation from uniform). Offsets rounded to 0.001.
 */
export function fitBias(
  payloads: readonly Payload[],
  stats: Stats,
  iterations = FIT_ITERATIONS,
  rate = FIT_RATE,
): BiasFit {
  const cos = cosines(
    payloads.map((p) => zVector(p, stats)),
    celebrityVectors(),
  )
  const k = celebrities.length
  const n = cos.length
  const target = 1 / k
  const bound = CELEBRITY_BIAS_BOUND
  const shares = (b: readonly number[]): number[] => {
    const c = new Array<number>(k).fill(0)
    for (const row of cos) {
      let best = 0
      for (let i = 1; i < k; i++) {
        const d = row[i]! + b[i]! - (row[best]! + b[best]!)
        if (d > 0 || (d === 0 && celebrities[i]!.id < celebrities[best]!.id)) best = i
      }
      c[best]!++
    }
    return c.map((x) => x / Math.max(1, n))
  }
  const quality = (sh: readonly number[]): [number, number, number] => [
    Math.max(...sh),
    sh.filter((x) => x === 0).length,
    sh.reduce((a, x) => a + (x - target) ** 2, 0),
  ]
  const better = (a: [number, number, number], b: [number, number, number]): boolean =>
    a[0] < b[0] - 1e-12 ||
    (Math.abs(a[0] - b[0]) <= 1e-12 && (a[1] < b[1] || (a[1] === b[1] && a[2] < b[2])))
  let b = new Array<number>(k).fill(0)
  let best = { b: [...b], q: quality(shares(b)), it: 0 }
  for (let it = 1; it <= iterations && n > 0; it++) {
    const sh = shares(b)
    const step = b.map((x, i) => x + rate * (target - sh[i]!))
    // Ranking depends only on differences, so re-centre before clamping: the bound then limits
    // the spread (max − min ≤ 2 × bound), not an arbitrary level.
    const mid = (Math.max(...step) + Math.min(...step)) / 2
    b = step.map((x) => Math.min(bound, Math.max(-bound, x - mid)))
    const rounded = b.map((x) => Math.round(x * 1000) / 1000)
    const q = quality(shares(rounded))
    if (better(q, best.q)) best = { b: rounded, q, it }
  }
  const bias: Record<string, number> = {}
  celebrities.forEach((c, i) => {
    if (best.b[i] !== 0) bias[c.id] = best.b[i]!
  })
  return {
    bias,
    iterations: best.it,
    maxShare: best.q[0],
    unreachable: best.q[1],
    bound: best.b.some((x) => Math.abs(x) >= bound - 1e-9),
  }
}

/** Similarity anchors: SIMILARITY_TARGETS at these top-1 score percentiles, plus the ends. */
export function similarityAnchors(topScores: readonly number[]): [number, number][] {
  const out: [number, number][] = [[-1, 0]]
  for (const [q, permille] of SIMILARITY_TARGETS) {
    const x = Math.round(Math.min(0.999, Math.max(-0.999, quantile(topScores, q))) * 1000) / 1000
    if (x > out[out.length - 1]![0]) out.push([x, permille])
  }
  out.push([1, 1000])
  return out
}

/** Top-1 scores under a bias (for the anchors). */
export function topScores(payloads: readonly Payload[], stats: Stats, bias: Bias): number[] {
  const b = biasVector(bias)
  return cosines(
    payloads.map((p) => zVector(p, stats)),
    celebrityVectors(),
  ).map((row) => {
    const r = rankRow(row, b)
    return row[r[0]!]! + b[r[0]!]!
  })
}

// ---------------------------------------------------------------- persona axes

/** Proposed scale ends: these percentiles of the raw input (p5 / p95). */
export const SCALE_QUANTILES = [0.05, 0.95] as const

type AgentPayload = Payload & { 2: AgentModule }
type Scale = PersonaAxisRule['scales'][number]

function rawInput(a: AgentModule, raw: string): number {
  const m = /^agent 14\.(\d)$/.exec(raw)
  return m ? ((a[AgentKey.axes] as unknown as number[])[Number(m[1])] ?? 0) : 0
}

export interface ScaleProposal {
  lo: number
  hi: number
  /** Percentiles taken on log10(1 + x) (transform log10p1), then mapped back to raw units. */
  log: boolean
  /** No proposal (too few samples or no spread): the current ends stay. */
  kept: boolean
}

/**
 * p5 / p95 of the raw values, rounded outward to integers. For an input with a transform
 * (mbti.json `transform`, e.g. log10p1 for heavy-tailed lengths and counts) the percentiles are
 * taken in the transformed space and mapped back.
 */
export function proposeScale(values: readonly number[], current: Scale): ScaleProposal {
  const log = current.transform === 'log10p1'
  const t = values.map((v) => transformed(v, current.transform))
  const back = (x: number): number => (log ? 10 ** x - 1 : x)
  const lo = Math.max(0, Math.floor(back(quantile(t, SCALE_QUANTILES[0])) + 1e-9))
  const hi = Math.ceil(back(quantile(t, SCALE_QUANTILES[1])) - 1e-9)
  if (values.length < 2 || !(hi > lo)) return { lo: current.lo, hi: current.hi, log, kept: true }
  return { lo, hi, log, kept: false }
}

/** Data-only positions (no semantic): thresholds compare people, semantic is self-only (PLAN). */
export function positions(
  payloads: readonly AgentPayload[],
  rules: readonly PersonaAxisRule[] = personaAxes,
): number[][] {
  return payloads.map((p) => rules.map((rule) => axisPosition(rule, p[2], undefined).position))
}

export interface InputResult {
  raw: string
  lo: number
  hi: number
  summary: Summary
  /** Share strictly beyond each end with the current scale: clipped, resolution lost. */
  atLo: number
  atHi: number
  proposed: ScaleProposal
  /** The same with the proposed ends. */
  atLoAfter: number
  atHiAfter: number
}

export interface AxisResult {
  code: string
  low: string
  high: string
  n: number
  provisional: number
  /** Median position with the proposed scale ends (transforms as in mbti.json), rounded. */
  calibrated: number
  /** Position spread with the current scales, then with the proposed ones. */
  positionsBefore: Summary
  positions: Summary
  inputs: InputResult[]
  /** Share of eligible samples on the high letter: current scales and threshold, then proposed. */
  highShare: { provisional: number; calibrated: number }
}

/** personaAxes with the proposed scale ends. */
export function proposedRules(rows: readonly AxisResult[]): PersonaAxisRule[] {
  return personaAxes.map((rule, k) => ({
    ...rule,
    scales: rule.scales.map((sc, j) => {
      const p = rows[k]!.inputs[j]!.proposed
      return { ...sc, lo: p.lo, hi: p.hi }
    }),
  }))
}

export function axes(payloads: readonly AgentPayload[]): AxisResult[] {
  const frac = (vs: readonly number[], f: (v: number) => boolean): number =>
    vs.length ? vs.filter(f).length / vs.length : NaN
  const inputs = personaAxes.map((rule) =>
    rule.scales.map((s): InputResult => {
      const vs = payloads.map((p) => rawInput(p[2], s.raw))
      const proposed = proposeScale(vs, s)
      return {
        raw: s.raw,
        lo: s.lo,
        hi: s.hi,
        summary: summarize(vs),
        atLo: frac(vs, (v) => v < s.lo),
        atHi: frac(vs, (v) => v > s.hi),
        proposed,
        atLoAfter: frac(vs, (v) => v < proposed.lo),
        atHiAfter: frac(vs, (v) => v > proposed.hi),
      }
    }),
  )
  const rules = personaAxes.map((rule, k) => ({
    ...rule,
    scales: rule.scales.map((sc, j) => ({
      ...sc,
      lo: inputs[k]![j]!.proposed.lo,
      hi: inputs[k]![j]!.proposed.hi,
    })),
  }))
  const before = positions(payloads)
  const after = positions(payloads, rules)
  return personaAxes.map((rule, k) => {
    const xs = after.map((row) => row[k]!)
    const old = before.map((row) => row[k]!)
    const calibrated = xs.length ? Math.round(median(xs)) : rule.threshold.value
    return {
      code: rule.code,
      low: rule.low,
      high: rule.high,
      n: xs.length,
      provisional: rule.threshold.value,
      calibrated,
      positionsBefore: summarize(old),
      positions: summarize(xs),
      inputs: inputs[k]!,
      highShare: {
        provisional: frac(old, (x) => x >= rule.threshold.value),
        calibrated: frac(xs, (x) => x >= calibrated),
      },
    }
  })
}

// ---------------------------------------------------------------- 16 types

export interface TypeResult {
  n: number
  codes: string[]
  provisional: Record<string, number>
  calibrated: Record<string, number>
  empty: string[]
  concentrated: string[]
}

export function allCodes(): string[] {
  return personaAxes.reduce<string[]>(
    (acc, r) => acc.flatMap((prefix) => [prefix + r.high, prefix + r.low]),
    [''],
  )
}

export function types(
  payloads: readonly AgentPayload[],
  rules: readonly PersonaAxisRule[],
  thresholds: readonly number[],
): TypeResult {
  const codes = allCodes()
  const count = (ts: readonly number[], pos: number[][]): Record<string, number> => {
    const c = Object.fromEntries(codes.map((x) => [x, 0]))
    for (const row of pos)
      c[personaAxes.map((r, k) => (row[k]! >= ts[k]! ? r.high : r.low)).join('')]!++
    return c
  }
  const calibrated = count(thresholds, positions(payloads, rules))
  const n = payloads.length
  return {
    n,
    codes,
    provisional: count(
      personaAxes.map((r) => r.threshold.value),
      positions(payloads),
    ),
    calibrated,
    empty: codes.filter((x) => calibrated[x] === 0),
    concentrated: n ? codes.filter((x) => calibrated[x]! / n > CONCENTRATED_SHARE) : [],
  }
}

// ---------------------------------------------------------------- whole run

export interface Analysis {
  samples: number
  celebrityEligible: number
  personaEligible: number
  features: FeatureResult[]
  /** Calibrated: new μ/σ, fitted bias, new similarity anchors. */
  celebrity: CelebrityResult
  /** Before: the constants currently in calibration.ts. */
  celebrityProvisional: CelebrityResult
  fit: BiasFit
  anchors: [number, number][]
  axes: AxisResult[]
  types: TypeResult
}

export function analyze(samples: readonly Sample[]): Analysis {
  const payloads = samples.map((s) => s.payload)
  const git = payloads.filter(celebrityEligible)
  const agent = payloads.filter(personaEligible)
  const features = featureStats(git)
  const stats = statsFrom(features)
  const fit = fitBias(git, stats)
  const anchors = similarityAnchors(topScores(git, stats, fit.bias))
  const axisRows = axes(agent)
  return {
    samples: payloads.length,
    celebrityEligible: git.length,
    personaEligible: agent.length,
    features,
    celebrity: celebrityDistribution(git, stats, fit.bias, anchors),
    celebrityProvisional: celebrityDistribution(
      git,
      USER_FEATURE_STATS,
      CELEBRITY_BIAS,
      SIMILARITY_ANCHORS,
    ),
    fit,
    anchors,
    axes: axisRows,
    types: types(
      agent,
      proposedRules(axisRows),
      axisRows.map((a) => a.calibrated),
    ),
  }
}

export interface Holdout {
  celebrity: CelebrityResult
  types: TypeResult
}

/** The fitted constants applied unchanged to another sample (held-out check against overfitting). */
export function holdout(samples: readonly Sample[], a: Analysis): Holdout {
  const payloads = samples.map((s) => s.payload)
  return {
    celebrity: celebrityDistribution(
      payloads.filter(celebrityEligible),
      statsFrom(a.features),
      a.fit.bias,
      a.anchors,
    ),
    types: types(
      payloads.filter(personaEligible),
      proposedRules(a.axes),
      a.axes.map((x) => x.calibrated),
    ),
  }
}

export interface Check {
  check: string
  target: string
  value: string
  pass: boolean
}

const pc = (x: number): string => `${(100 * x).toFixed(2)}%`

/** The G3 outcome checks (user decision, 2026-12-05). */
export function outcomeChecks(a: Analysis, h: Holdout | null): Check[] {
  const typeShares = (t: TypeResult): number[] =>
    t.codes.map((c) => t.calibrated[c]! / Math.max(1, t.n))
  const ts = typeShares(a.types)
  const clip = Math.max(
    ...a.axes.flatMap((x) => x.inputs.flatMap((i) => [i.atLoAfter, i.atHiAfter])),
  )
  const maxBias = Math.max(0, ...Object.values(a.fit.bias).map(Math.abs))
  const out: Check[] = [
    {
      check: 'Persona types reachable',
      target: '16 of 16',
      value: `${16 - a.types.empty.length} of 16`,
      pass: a.types.empty.length === 0,
    },
    {
      check: 'Largest persona type',
      target: '≤ 20%',
      value: pc(Math.max(...ts)),
      pass: Math.max(...ts) <= 0.2,
    },
    {
      check: 'Smallest persona type',
      target: '≥ 1%',
      value: pc(Math.min(...ts)),
      pass: Math.min(...ts) >= 0.01,
    },
    {
      check: 'Celebrity top-1 share, max',
      target: '≤ 6%',
      value: pc(a.celebrity.maxShare),
      pass: a.celebrity.maxShare <= MAX_TOP1_SHARE,
    },
    {
      check: 'Celebrities reachable (someone’s top match)',
      target: `${a.celebrity.rows.length} of ${a.celebrity.rows.length}`,
      value: `${a.celebrity.rows.length - a.celebrity.unreachable.length} of ${a.celebrity.rows.length}`,
      pass: a.celebrity.unreachable.length === 0,
    },
    {
      check: 'Axis input clipping, worst end',
      target: '≤ 5%',
      value: pc(clip),
      pass: clip <= 0.05,
    },
    {
      check: 'Similarity display follows rank',
      target: 'every user',
      value: a.celebrity.displayFollowsRank ? 'every user' : 'violated',
      pass: a.celebrity.displayFollowsRank,
    },
    {
      check: '|CELEBRITY_BIAS|, max',
      target: `≤ ${CELEBRITY_BIAS_BOUND}`,
      value: maxBias.toFixed(3),
      pass: maxBias <= CELEBRITY_BIAS_BOUND + 1e-9,
    },
  ]
  if (h) {
    const hs = typeShares(h.types)
    out.push(
      {
        check: 'Held out: persona types, smallest / largest',
        target: '≥ 1% / ≤ 20%',
        value: `${pc(Math.min(...hs))} / ${pc(Math.max(...hs))}`,
        pass: Math.min(...hs) >= 0.01 && Math.max(...hs) <= 0.2,
      },
      {
        check: 'Held out: celebrity top-1 share, max',
        target: '≤ 6%',
        value: pc(h.celebrity.maxShare),
        pass: h.celebrity.maxShare <= MAX_TOP1_SHARE,
      },
      {
        check: 'Held out: celebrities reachable',
        target: `${h.celebrity.rows.length} of ${h.celebrity.rows.length}`,
        value: `${h.celebrity.rows.length - h.celebrity.unreachable.length} of ${h.celebrity.rows.length}`,
        pass: h.celebrity.unreachable.length === 0,
      },
    )
  }
  return out
}
