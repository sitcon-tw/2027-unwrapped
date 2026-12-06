// Act 2 sections (CONNECT): data-matrix §2 "第二幕".

import {
  AgentAxesKey,
  AgentKey,
  GitKey,
  GitSessionKey,
  LeaksKey,
  SemanticKey,
  ShellKey,
  type AgentModule,
  type Payload,
  type SemanticModule,
} from '@unwrapped/codec'

import { DAYTIME_HOURS, THRESHOLDS } from './calibration'
import {
  agentName,
  code,
  modelName,
  personaAxes,
  toolKey,
  toolName,
  type PersonaAxisRule,
  type ScaleTransform,
} from './data'
import { scale } from './rules'
import { missing, ok } from './section'
import type {
  AgentLineupVM,
  AgentPersonaVM,
  AngerReasonsVM,
  AxisKey,
  AxisVM,
  CollabCode,
  CollabStylesVM,
  DateRange,
  LeakLevelCode,
  MostlyHarmlessVM,
  PersonaCode,
  QuizResult,
  Section,
  UniverseTwinVM,
} from './types'
import { byHour, clamp, permille, sum, toLocal } from './util'

// ---------------------------------------------------------------- 2.1

export function agentLineup(p: Payload, agentRange: DateRange | null): Section<AgentLineupVM> {
  const a = p[2]
  if (!a) return missing('module-off')
  return ok({
    agents: a[AgentKey.usage].map(([id, sessions, messages, replies]) => ({
      id,
      name: agentName(id),
      sessions,
      messages,
      replies,
    })),
    models: a[AgentKey.models].map(([id, replies]) => ({ id, name: modelName(id), replies })),
    sessions: a[AgentKey.sessions],
    messages: a[AgentKey.messages],
    charsTyped: a[AgentKey.chars],
    range: agentRange,
    tools: a[AgentKey.tools]
      .slice(0, 3)
      .map(([id, calls]) => ({ id, key: toolKey(id), name: toolName(id), calls })),
  })
}

// ---------------------------------------------------------------- 2.2

/**
 * Peak 2-hour anger window relative to daytime (10:00-17:59). Hourly anger rate = angry
 * messages (semantic 1) / messages that hour (agent 7 summed over weekdays). Window rate and
 * daytime rate are pooled (Σ angry / Σ messages). Null when daytime has no rate to compare
 * against or the ratio is below 1.5.
 */
export function angerPeak(
  angerHours: readonly number[],
  hourWeek: readonly number[],
): AngerReasonsVM['peak'] {
  const msgs = byHour(hourWeek)
  let dayA = 0
  let dayM = 0
  for (let h = DAYTIME_HOURS.from; h < DAYTIME_HOURS.to; h++) {
    dayA += angerHours[h] ?? 0
    dayM += msgs[h] ?? 0
  }
  if (dayA <= 0 || dayM <= 0) return null
  const dayRate = dayA / dayM
  let best: { fromHour: number; rate: number } | null = null
  for (let h = 0; h < 24; h++) {
    const h2 = (h + 1) % 24
    const m = (msgs[h] ?? 0) + (msgs[h2] ?? 0)
    if (m <= 0) continue
    const rate = ((angerHours[h] ?? 0) + (angerHours[h2] ?? 0)) / m
    if (!best || rate > best.rate) best = { fromHour: h, rate }
  }
  if (!best) return null
  const ratio = Math.round((best.rate / dayRate) * 10) / 10
  if (!(ratio >= THRESHOLDS.minPeakRatio)) return null
  return { fromHour: best.fromHour, toHour: (best.fromHour + 2) % 24, ratio }
}

export function angerReasons(p: Payload): Section<AngerReasonsVM> {
  const a = p[2]
  const s: SemanticModule | undefined = p[4]
  if (!a || !s) return missing('module-off')
  const sample = s[SemanticKey.samples][0]
  const reasons = s[SemanticKey.anger]
    .filter(([id, count]) => id !== 0 && count > 0)
    .map(([id, count]) => ({ code: code('anger', id), id, share: permille(count, sample), count }))
    .sort((x, y) => y.count - x.count || x.id - y.id)
  if (sum(reasons.map((r) => r.count)) < THRESHOLDS.minAngry) return missing('too-little-data')
  const loop = a[AgentKey.longestLoop]
  const shown = loop >= THRESHOLDS.minLoop
  const quote = s[SemanticKey.angerQuote]
  const warmth = a[AgentKey.warmth]
  return ok({
    reasons,
    peak: angerPeak(s[SemanticKey.angerHours], a[AgentKey.hourWeek]),
    cross: s[SemanticKey.angerCross].map(([id, buckets]) => ({ id, buckets: [...buckets] })),
    longestLoop: shown ? loop : null,
    loopAt: shown ? toLocal(a[AgentKey.loopAt]) : null,
    sampleSize: sample,
    quote: quote ? { code: code('anger', quote[0]), text: quote[1] } : null,
    warmth: warmth ? { thanks: warmth[0], swears: warmth[1] } : null,
  })
}

// ---------------------------------------------------------------- 2.3

export function collabStyles(p: Payload): Section<CollabStylesVM> {
  const s = p[4]
  if (!p[2] || !s) return missing('module-off')
  const sample = s[SemanticKey.samples][1]
  if (sample < THRESHOLDS.minCollabSessions) return missing('too-little-data')
  const distribution = s[SemanticKey.collab]
    .filter(([, n]) => n > 0)
    .map(([id, n]) => ({
      code: code('collab', id) as CollabCode,
      share: permille(n, sample),
      n,
      id,
    }))
    .sort((x, y) => y.n - x.n || x.id - y.id)
    .map(({ code: c, share }) => ({ code: c, share }))
  const top = distribution[0]
  if (!top) return missing('too-little-data')
  const ex = s[SemanticKey.collabExamples]?.find(([id]) => code('collab', id) === top.code)
  const start = ex ? toLocal(ex[1]) : null
  return ok({
    distribution,
    top,
    sampleSize: sample,
    example:
      ex && start
        ? { code: top.code, start, minutes: ex[2], messages: ex[3], interrupts: ex[4] }
        : null,
  })
}

// ---------------------------------------------------------------- 2.4

const LEAK_LEVELS: LeakLevelCode[] = ['MOSTLY_HARMLESS', 'MILD', 'DANGEROUS', 'DONT_PANIC']

/**
 * Leak receipts. The section exists whenever the leaks module ran; whether the story plays
 * also needs the agent module (availability.ts), since without agent act 2 is replaced by 2.0.
 */
export function mostlyHarmless(p: Payload): Section<MostlyHarmlessVM> {
  const l = p[5]
  if (!l) return missing('module-off')
  const items = l[LeaksKey.items]
  const bySource = { pasted: 0, agentRead: 0, shell: 0 }
  const types = new Map<number, number>()
  const months = new Set<number>()
  let level = 1
  let worst: (typeof items)[number] | undefined
  for (const item of items) {
    const [type, source, month, lvl, count] = item
    if (count <= 0) continue
    if (!worst || lvl > worst[3] || (lvl === worst[3] && count > worst[4])) worst = item
    if (source === 0) bySource.pasted += count
    else if (source === 1) bySource.agentRead += count
    else bySource.shell += count
    types.set(type, (types.get(type) ?? 0) + count)
    months.add(month)
    level = Math.max(level, lvl)
  }
  const total = l[LeaksKey.total]
  return ok({
    total,
    bySource,
    byType: [...types]
      .sort((x, y) => y[1] - x[1] || x[0] - y[0])
      .map(([t, count]) => ({ code: code('leakType', t), count })),
    maxLevel: LEAK_LEVELS[clamp(level, 1, 4) - 1]!,
    onlyExampleKeys: l[LeaksKey.exampleKey] && total === 0,
    exampleKeySeen: l[LeaksKey.exampleKey],
    months: [...months].sort((x, y) => x - y),
    worst: worst
      ? {
          type: code('leakType', worst[0]),
          source: worst[1] === 0 ? 'pasted' : worst[1] === 1 ? 'agentRead' : 'shell',
          month: worst[2],
          level: LEAK_LEVELS[clamp(worst[3], 1, 4) - 1]!,
          count: worst[4],
        }
      : null,
  })
}

/** Leak mini card: pasted findings only, by type. */
export function pastedLeaksByType(p: Payload): { code: string; count: number }[] {
  const types = new Map<number, number>()
  for (const [type, source, , , count] of p[5]?.[LeaksKey.items] ?? [])
    if (source === 0 && count > 0) types.set(type, (types.get(type) ?? 0) + count)
  return [...types]
    .sort((x, y) => y[1] - x[1] || x[0] - y[0])
    .map(([t, count]) => ({ code: code('leakType', t), count }))
}

// ---------------------------------------------------------------- 2.5

const AXIS_KEYS: Record<PersonaAxisRule['code'], AxisKey> = {
  ENERGY: 'energy',
  DETAIL: 'detail',
  TONE: 'tone',
  PROCESS: 'process',
}

/** `agent 14.3` -> raw axis value; `semantic 6[0]` -> semantic axis value. */
function rawValue(a: AgentModule, ref: string): number {
  const m = /^agent 14\.(\d)$/.exec(ref)
  if (!m) return 0
  return a[AgentKey.axes][Number(m[1]) as (typeof AgentAxesKey)[keyof typeof AgentAxesKey]] ?? 0
}
function semanticValue(s: SemanticModule, ref: string): number | null {
  const m = /^semantic 6\[(\d)\]$/.exec(ref)
  if (!m) return null
  return s[SemanticKey.axes][Number(m[1])] ?? null
}

/** mbti.json `position.transform`: applied to the input and to both scale ends. */
export function transformed(x: number, t: ScaleTransform | undefined): number {
  return t === 'log10p1' ? Math.log10(1 + Math.max(0, x)) : x
}

/** Data-derived position on one axis per mbti.json `position`. */
export function axisPosition(
  rule: PersonaAxisRule,
  a: AgentModule,
  s: SemanticModule | undefined,
): { position: number; inputs: Record<string, number>; semantic: boolean } {
  const inputs: Record<string, number> = {}
  let pos: number
  const scaled = rule.scales.map((sc) => {
    const x = rawValue(a, sc.raw)
    inputs[sc.raw] = x
    const t = (v: number): number => transformed(v, sc.transform)
    return { w: sc.weight, s: scale(t(x), t(sc.lo), t(sc.hi)) }
  })
  if (scaled.every((x) => x.w > 0)) {
    const den = sum(scaled.map((x) => x.w))
    pos = den > 0 ? sum(scaled.map((x) => x.w * x.s)) / den : 0.5
  } else {
    const pos_ = scaled.filter((x) => x.w > 0)
    const neg = scaled.filter((x) => x.w < 0)
    const j = pos_.length ? sum(pos_.map((x) => x.w * x.s)) / sum(pos_.map((x) => x.w)) : 0
    const i = neg.length ? sum(neg.map((x) => -x.w * x.s)) / sum(neg.map((x) => -x.w)) : 0
    pos = 0.5 + 0.5 * (j - i)
  }
  let permilleValue = Math.round(1000 * pos)
  let semantic = false
  if (rule.semantic && s) {
    const v = semanticValue(s, rule.semantic.field)
    if (v !== null) {
      inputs[rule.semantic.field] = v
      const w = rule.semantic.weight
      permilleValue = Math.round((1 - w) * permilleValue + w * v)
      semantic = true
    }
  }
  return { position: clamp(permilleValue, 0, 1000), inputs, semantic }
}

export function dataAxes(a: AgentModule, s: SemanticModule | undefined): AxisVM[] {
  return personaAxes.map((rule) => {
    const { position, inputs, semantic } = axisPosition(rule, a, s)
    const letter = (position >= rule.threshold.value ? rule.high : rule.low) as AxisVM['letter']
    return {
      axis: AXIS_KEYS[rule.code],
      position: { kind: 'data', permille: position },
      letter,
      inputs,
      semantic,
    }
  })
}

export function quizAxes(q: QuizResult): AxisVM[] {
  return personaAxes.map((rule) => {
    const axis = AXIS_KEYS[rule.code]
    const [low, high] = q.votes[axis]
    const highVotes = clamp(high, 0, 3) as 0 | 1 | 2 | 3
    return {
      axis,
      position: { kind: 'quiz', highVotes },
      letter: (high > low ? rule.high : rule.low) as AxisVM['letter'],
      inputs: { low, high },
      semantic: false,
    }
  })
}

export const codeOf = (axes: readonly AxisVM[]): PersonaCode =>
  axes.map((x) => x.letter).join('') as PersonaCode

/** Axes where two persona codes differ, in axis order. */
export function compareCodes(
  a: PersonaCode,
  b: PersonaCode,
): { count: number; differing: AxisKey[] } {
  const keys: AxisKey[] = ['energy', 'detail', 'tone', 'process']
  const differing = keys.filter((_, i) => a[i] !== b[i])
  return { count: differing.length, differing }
}

export function agentPersona(
  p: Payload,
  quiz: QuizResult | null,
  selfMbti: string | null,
): Section<AgentPersonaVM> {
  const a = p[2]
  if (!a) return missing('module-off')
  if (a[AgentKey.transcriptMessages] < THRESHOLDS.minPersonaMessages)
    return missing('too-little-data')
  const axes = dataAxes(a, p[4]) as AgentPersonaVM['axes']
  const c = codeOf(axes)
  const raw = a[AgentKey.axes]
  return ok({
    code: c,
    basis: 'data',
    axes,
    evidence: {
      charsPerMessage: raw[AgentAxesKey.charsPerMessage],
      messagesPerSession: raw[AgentAxesKey.messagesPerSession],
      detailed: raw[AgentAxesKey.detailed],
      feeling: raw[AgentAxesKey.feeling],
      interruptRate: raw[AgentAxesKey.interruptRate],
      planRate: raw[AgentAxesKey.planRate],
    },
    quizCompare: quiz
      ? { quizCode: quiz.type, differing: compareCodes(quiz.type, c).differing }
      : null,
    selfMbti,
  })
}

// ---------------------------------------------------------------- 2.6

const I16 = (x: number): number => clamp(Math.round(x), -32768, 32767)

/**
 * The twin vector: 32 x i16, all on a permille-like scale so no dimension dominates.
 *  0..11  commits per 2-hour local bucket (00-02 ... 22-24), ‰ of commits (agent messages
 *         when there is no git module)
 * 12..18  commits per weekday Mon..Sun, ‰ (same fallback)
 * 19..22  persona axis positions energy, detail, tone, process (‰)
 * 23      late-night share (git 10)
 * 24      burstiness (git 11, -1000..1000)
 * 25      language entropy, millibits / 4 (0..~1000)
 * 26      weekend share (git 16.3)
 * 27      volume: 250 × log10(1 + commits)
 * 28      share of the top language (git 7[0])
 * 29      fixes + reverts per commit, ‰
 * 30      distinct shell commands, 250 × log10(1 + n) (0 without shell)
 * 31      agent messages, 250 × log10(1 + n)
 */
export function twinVector(p: Payload, axes: readonly AxisVM[] | null): number[] {
  const git = p[1]
  const a = p[2]
  const hw = git?.[GitKey.hourWeek] ?? a?.[AgentKey.hourWeek] ?? []
  const total = sum(hw)
  const hours = byHour(hw)
  const v: number[] = []
  for (let b = 0; b < 12; b++)
    v.push(permille((hours[2 * b] ?? 0) + (hours[2 * b + 1] ?? 0), total))
  for (let d = 0; d < 7; d++) v.push(permille(sum(hw.slice(d * 24, d * 24 + 24)), total))
  for (let i = 0; i < 4; i++) {
    const pos = axes?.[i]?.position
    v.push(
      pos?.kind === 'data' ? pos.permille : pos?.kind === 'quiz' ? 125 + 250 * pos.highVotes : 500,
    )
  }
  const commits = git?.[GitKey.commits] ?? 0
  const log = (n: number): number => 250 * Math.log10(1 + Math.max(0, n))
  v.push(git?.[GitKey.lateNight] ?? 0)
  v.push(git?.[GitKey.burstiness] ?? 0)
  v.push((git?.[GitKey.languageEntropy] ?? 0) / 4)
  v.push(git?.[GitKey.sessions][GitSessionKey.weekend] ?? 0)
  v.push(log(commits))
  v.push(git?.[GitKey.languages][0]?.[1] ?? 0)
  v.push(git ? permille(git[GitKey.fixes] + git[GitKey.reverts], commits) : 0)
  v.push(log(p[3]?.[ShellKey.distinct] ?? 0))
  v.push(log(a?.[AgentKey.messages] ?? 0))
  return v.map(I16)
}

export function universeTwin(
  p: Payload,
  persona: Section<AgentPersonaVM>,
): Section<UniverseTwinVM> {
  if (!p[2]) return missing('module-off')
  // Command refs are dictionary ids only (D3-3): the top command is the gift.
  const gift = p[3]?.[ShellKey.top][0]
  return ok({
    vector: twinVector(p, persona.ok ? persona.value.axes : null),
    giftCommand: gift ? gift[0] : null,
  })
}
