// The calibration itself: given decoded payloads, compute the new constants and the checks the
// report prints. Pure apart from reading the workspace tables through ./workspace.

import type { Sample } from './samples.ts'
import { summarize, mean, median, quantile, sd, type Summary } from './stats.ts'
import {
  AgentKey,
  axisPosition,
  CELEBRITY_FEATURES,
  celebrities,
  celebrityStats,
  celebrityZ,
  personaAxes,
  similarityPermille,
  THRESHOLDS,
  USER_FEATURE_STATS,
  userRaw,
  Z_CLAMP,
  type AgentModule,
  type Celebrity,
  type CelebrityFeature,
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
      .map((p) => userRaw(p, null)[feature])
      .filter((x): x is number => x !== null && Number.isFinite(x))
      .map((x) => transform(feature, x))
    const d = DECIMALS[feature]
    const m = mean(xs)
    const s = sd(xs)
    const unit = 10 ** -d
    let note: string | null = null
    if (feature === 'collab')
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
  const raw = userRaw(p, null)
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

/** Same order as rankCelebrities: cosine descending, ties by id ascending. */
function ranking(
  zu: readonly number[],
  zc: readonly number[][],
  list: readonly Celebrity[],
): number[] {
  const cos = zc.map((c) => cosine(zu, c))
  return list
    .map((_, i) => i)
    .sort((a, b) => cos[b]! - cos[a]! || (list[a]!.id < list[b]!.id ? -1 : 1))
}

export interface CelebrityRow {
  id: string
  name: string
  top1: number
  top3: number
}

export interface HotSuggestion {
  id: string
  name: string
  share: number
  /** Feature whose |z| is largest in the celebrity's profile. */
  feature: CelebrityFeature
  z: number
  /** Smallest shrink of that z (multiply by factor) that brings the share to <= HOT_SHARE. */
  factor: number | null
  shareAfter: number | null
}

export interface CelebrityResult {
  n: number
  rows: CelebrityRow[]
  hot: HotSuggestion[]
  /** "風格相似度" permille of each user's top match. */
  similarity: Summary
}

function top1Counts(users: readonly number[][], zc: readonly number[][]): number[] {
  const counts = zc.map(() => 0)
  for (const u of users) counts[ranking(u, zc, celebrities)[0]!]!++
  return counts
}

export function celebrityDistribution(payloads: readonly Payload[], stats: Stats): CelebrityResult {
  const users = payloads.map((p) => zVector(p, stats))
  const zc = celebrityVectors()
  const top1 = zc.map(() => 0)
  const top3 = zc.map(() => 0)
  const sims: number[] = []
  for (const u of users) {
    const r = ranking(u, zc, celebrities)
    top1[r[0]!]!++
    for (const i of r.slice(0, 3)) top3[i]!++
    sims.push(similarityPermille(cosine(u, zc[r[0]!]!)))
  }
  const n = users.length
  const rows = celebrities
    .map((c, i) => ({ id: c.id, name: c.name, top1: top1[i]!, top3: top3[i]! }))
    .sort((a, b) => b.top1 - a.top1 || b.top3 - a.top3 || (a.id < b.id ? -1 : 1))
  const hot: HotSuggestion[] = []
  if (n > 0)
    celebrities.forEach((c, i) => {
      const share = top1[i]! / n
      if (share <= HOT_SHARE) return
      let j = 0
      zc[i]!.forEach((z, k) => {
        if (Math.abs(z) > Math.abs(zc[i]![j]!)) j = k
      })
      let factor: number | null = null
      let shareAfter: number | null = null
      for (let f = 0.9; f >= 0.29; f -= 0.1) {
        const trial = zc.map((v) => [...v])
        trial[i]![j]! *= f
        const s = top1Counts(users, trial)[i]! / n
        if (s <= HOT_SHARE) {
          factor = Math.round(f * 10) / 10
          shareAfter = s
          break
        }
      }
      hot.push({
        id: c.id,
        name: c.name,
        share,
        feature: CELEBRITY_FEATURES[j]!,
        z: zc[i]![j]!,
        factor,
        shareAfter,
      })
    })
  return { n, rows, hot, similarity: summarize(sims) }
}

// ---------------------------------------------------------------- persona axes

/**
 * Heavy-tailed inputs (a length and a count, not shares): their scale ends are proposed from
 * percentiles of log10(1 + x), and the report shows what a log mapping would change.
 */
export const LOG_INPUTS: ReadonlySet<string> = new Set(['agent 14.0', 'agent 14.1'])
/** Proposed scale ends: these percentiles of the raw input (p5 / p95). */
export const SCALE_QUANTILES = [0.05, 0.95] as const

type AgentPayload = Payload & { 2: AgentModule }
type Scale = PersonaAxisRule['scales'][number]

const log1p10 = (x: number): number => Math.log10(1 + Math.max(0, x))

function rawInput(a: AgentModule, raw: string): number {
  const m = /^agent 14\.(\d)$/.exec(raw)
  return m ? ((a[AgentKey.axes] as unknown as number[])[Number(m[1])] ?? 0) : 0
}

export interface ScaleProposal {
  lo: number
  hi: number
  /** Percentiles taken on log10(1 + x), then mapped back to raw units. */
  log: boolean
  /** No proposal (too few samples or no spread): the current ends stay. */
  kept: boolean
}

/** p5 / p95 of the raw values (in log space for LOG_INPUTS), rounded outward to integers. */
export function proposeScale(values: readonly number[], current: Scale): ScaleProposal {
  const log = LOG_INPUTS.has(current.raw)
  const t = values.map((v) => (log ? log1p10(v) : v))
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

/**
 * Positions under the proposed log mapping, which the model does not have yet: LOG_INPUTS and
 * their scale ends go through log10(1 + x) before the linear scale. Same rule otherwise.
 */
export function logPositions(
  payloads: readonly AgentPayload[],
  rules: readonly PersonaAxisRule[],
): number[][] {
  return payloads.map((p) => {
    // agent 14 is a keyed map (CBOR int keys), not an array.
    const axes = { ...(p[2][AgentKey.axes] as unknown as Record<number, number>) }
    for (const raw of LOG_INPUTS) {
      const k = Number(/(\d)$/.exec(raw)![1])
      axes[k] = log1p10(axes[k] ?? 0)
    }
    const a = { ...p[2], [AgentKey.axes]: axes } as unknown as AgentModule
    return rules.map((rule) => {
      const logRule = {
        ...rule,
        scales: rule.scales.map((sc) =>
          LOG_INPUTS.has(sc.raw) ? { ...sc, lo: log1p10(sc.lo), hi: log1p10(sc.hi) } : sc,
        ),
      }
      return axisPosition(logRule, a, undefined).position
    })
  })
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
  /** Median position with the proposed scale ends, rounded: the new threshold. */
  calibrated: number
  /** Position spread with the current scales, then with the proposed ones. */
  positionsBefore: Summary
  positions: Summary
  inputs: InputResult[]
  /** Share of eligible samples on the high letter: current scales and threshold, then proposed. */
  highShare: { provisional: number; calibrated: number }
  /** With the log mapping (needs the model change in the report): spread and median threshold. */
  logMapping: { applies: boolean; positions: Summary; threshold: number }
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
  const logged = logPositions(payloads, rules)
  return personaAxes.map((rule, k) => {
    const xs = after.map((row) => row[k]!)
    const old = before.map((row) => row[k]!)
    const lg = logged.map((row) => row[k]!)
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
      logMapping: {
        applies: rule.scales.some((sc) => LOG_INPUTS.has(sc.raw)),
        positions: summarize(lg),
        threshold: lg.length ? Math.round(median(lg)) : rule.threshold.value,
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
  celebrity: CelebrityResult
  celebrityProvisional: CelebrityResult
  axes: AxisResult[]
  types: TypeResult
}

export function analyze(samples: readonly Sample[]): Analysis {
  const payloads = samples.map((s) => s.payload)
  const git = payloads.filter(celebrityEligible)
  const agent = payloads.filter(personaEligible)
  const features = featureStats(git)
  const axisRows = axes(agent)
  return {
    samples: payloads.length,
    celebrityEligible: git.length,
    personaEligible: agent.length,
    features,
    celebrity: celebrityDistribution(git, statsFrom(features)),
    celebrityProvisional: celebrityDistribution(git, USER_FEATURE_STATS),
    axes: axisRows,
    types: types(
      agent,
      proposedRules(axisRows),
      axisRows.map((a) => a.calibrated),
    ),
  }
}
