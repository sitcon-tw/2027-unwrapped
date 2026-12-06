// finalize for the semantic module: check the labels against the key, score the canaries,
// check the verdicts, and compute semantic key 0..8.

import {
  SemanticKey,
  type CodeCount,
  type CollabExample,
  type SemanticModule,
} from '@unwrapped/codec/node'
import codes from '@unwrapped/codec/dict/codes.json' with { type: 'json' }

import { scan } from '../leaks/rules'
import { axisPermille, type Axis } from './axes'
import { graphemeList } from './mask'
import { angerScore } from './select'
import { LABEL_TASKS, TASK_SECTION, taskCodes, type LabelTask, type SemanticKeyFile } from './tasks'

/** Minimum canary accuracy in permille. */
export const MIN_CANARY = 800
export const MAX_VERDICT_GRAPHEMES = 40

export const QUALITY_MESSAGE =
  '判讀品質不足，請重跑 (label quality too low, please run the labelling again)'

type Json = unknown
type Labels = Partial<Record<LabelTask | 'verdict', Json>>

export interface ValidateInput {
  key: SemanticKeyFile
  labels: Labels
  repoNames: readonly string[]
  /** Path of labels/verdict.json, quoted in refusal messages. */
  verdictFile?: string
}

export type ValidateResult =
  { ok: true; data: SemanticModule; canary: number } | { ok: false; issues: string[] }

const codeId = (task: LabelTask, code: string): number | undefined =>
  (codes[TASK_SECTION[task]].entries as { id: number; code: string }[]).find((e) => e.code === code)
    ?.id

const isObj = (v: Json): v is Record<string, Json> =>
  v !== null && typeof v === 'object' && !Array.isArray(v)

const few = (ids: string[]) => ids.slice(0, 3).join(', ') + (ids.length > 3 ? ', …' : '')

/** Generic directory names that are not identifying on their own. */
const GENERIC_NAMES = new Set(
  'code test tests demo docs blog notes site main work home temp projects project src app apps web api config dotfiles playground sandbox scripts tools utils lib www backend frontend server client repo repos github gitlab dev'.split(
    ' ',
  ),
)

/** Repo names (and their owner / name parts) that a verdict must not contain. */
export function repoTerms(names: readonly string[]): string[] {
  const out = new Set<string>()
  for (const n of names)
    for (const p of [n, ...n.split('/')]) {
      const t = p.trim().toLowerCase()
      if (t.length >= 3 && !GENERIC_NAMES.has(t)) out.add(t)
    }
  return [...out]
}

const SENTENCE_END = /[。！？!?.…～~]+$/
const INNER_STOP = /[。！？!?]|\.\s/

/** Rules a verdict sentence can break (finalize refuses; it never drops a sentence). */
export type VerdictRule =
  | 'empty'
  | 'too-long'
  | 'multi-line'
  | 'multi-sentence'
  | 'secret'
  | 'url'
  | 'email'
  | 'handle'
  | 'path'
  | 'placeholder'
  | 'repo-name'

export interface VerdictProblem {
  rule: VerdictRule
  /** What is wrong, in one clause. */
  detail: string
  /** The offending text, masked (never the full span). */
  span?: string
}

const URL_SPAN =
  /\b(?:https?|ftp|ssh|git|wss?):\/\/\S+|\bwww\.\S+|\b[\w-]+(?:\.[\w-]+)*\.(?:com|org|net|io|dev|tw|app|ai|co|me|gov|edu)\b\S*/i
const EMAIL_SPAN = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/
const HANDLE_SPAN = /@[\w.-]*/
const PLACEHOLDER_SPAN = /⟦[^⟧]*⟧?|⟧/
const PATH_SPAN =
  /(?:~|\.{1,2}|[\w.@+-]+)?\/[\w.@+-]*(?:\/[\w.@+-]*)*|[A-Za-z]:\\\S*|\\[\w.-]+|\b[\w-]+\.(?:ts|tsx|js|jsx|py|rs|go|md|json|ya?ml|toml|sh|env|txt)\b/

/** Mask a span for a refusal message: first 2 and last 2 characters, or less when short. */
export function maskSpan(span: string): string {
  const g = graphemeList(span.replace(/\s+/g, ' '))
  if (g.length >= 8) return `${g.slice(0, 2).join('')}…${g.slice(-2).join('')}`
  if (g.length >= 3) return `${g[0]}…`
  return '…'
}

/** Why a verdict sentence is refused, or undefined when it passes. */
export function verdictProblem(text: string, repos: readonly string[]): VerdictProblem | undefined {
  const t = text.trim()
  if (t.length === 0) return { rule: 'empty', detail: 'is empty' }
  // secrets first: the most serious problem, reported even when other rules also fail
  const hit = scan(t)[0]
  if (hit)
    return {
      rule: 'secret',
      detail: 'matches a secret pattern (leak rules); never put keys or tokens in a verdict',
      span: hit.secret,
    }
  const n = graphemeList(t).length
  if (n > MAX_VERDICT_GRAPHEMES)
    return {
      rule: 'too-long',
      detail: `is ${n} graphemes long, over the limit of ${MAX_VERDICT_GRAPHEMES} (punctuation counts); remove at least ${n - MAX_VERDICT_GRAPHEMES}`,
    }
  if (/[\n\r]/.test(t)) return { rule: 'multi-line', detail: 'spans several lines; write one line' }
  if (INNER_STOP.test(t.replace(SENTENCE_END, '')))
    return {
      rule: 'multi-sentence',
      detail: 'is more than one sentence; keep a single sentence with no inner 。！？',
    }
  const checks: [VerdictRule, RegExp, string][] = [
    ['email', EMAIL_SPAN, 'contains an email address; remove it'],
    ['url', URL_SPAN, 'contains a URL or domain; remove it'],
    ['handle', HANDLE_SPAN, 'contains an @ handle or @ sign; remove it'],
    ['placeholder', PLACEHOLDER_SPAN, 'contains a ⟦…⟧ placeholder; describe the habit instead'],
    ['path', PATH_SPAN, 'contains a file path or file name; remove it'],
  ]
  for (const [rule, re, detail] of checks) {
    const m = re.exec(t)
    if (m) return { rule, detail, span: m[0] }
  }
  const low = t.toLowerCase()
  const isWord = (c: string | undefined) => c !== undefined && /[a-z0-9_-]/i.test(c)
  for (const r of repos) {
    let at = low.indexOf(r)
    while (at !== -1) {
      if (!isWord(low[at - 1]) && !isWord(low[at + r.length]))
        return {
          rule: 'repo-name',
          detail: 'names one of your repos or projects; describe it without the name',
          span: t.slice(at, at + r.length),
        }
      at = low.indexOf(r, at + 1)
    }
  }
  return undefined
}

/** Refusal message for verdict `index` (0-based): number, rule, masked span, next step. */
export function verdictIssue(index: number, p: VerdictProblem, labelsFile: string): string {
  const span = p.span === undefined ? '' : ` (offending text, masked: "${maskSpan(p.span)}")`
  return (
    `verdict ${index + 1} of 3 refused [rule: ${p.rule}]: it ${p.detail}${span}. ` +
    `Next: rewrite verdicts[${index}] in ${labelsFile}, then run finalize again.`
  )
}

/**
 * The quote for story 2.2: among real items labelled with the top non-OTHER reason, the one that
 * looks most heated (angerScore), shorter first on ties. Quotes with a secret are never used.
 */
function pickAngerQuote(
  anger: CodeCount[],
  items: { id: string; code: number }[],
  key: SemanticKeyFile,
): readonly [number, string] | undefined {
  const top = anger.find(([code]) => code !== 0)?.[0]
  if (top === undefined) return undefined
  const quotes = items
    .filter((r) => r.code === top)
    .map((r) => key.anger[r.id]?.quote)
    .filter((q): q is string => q !== undefined && !q.includes('⟦secret⟧') && scan(q).length === 0)
    .sort(
      (a, b) =>
        angerScore(b) - angerScore(a) ||
        graphemeList(a).length - graphemeList(b).length ||
        (a < b ? -1 : 1),
    )
  return quotes[0] === undefined ? undefined : ([top, quotes[0]] as const)
}

function counts(entries: Iterable<number>): CodeCount[] {
  const m = new Map<number, number>()
  for (const e of entries) m.set(e, (m.get(e) ?? 0) + 1)
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])
}

export function validateLabels(input: ValidateInput): ValidateResult {
  const { key, labels } = input
  const issues: string[] = []
  let canaryTotal = 0
  let canaryRight = 0
  const real: Record<LabelTask, { id: string; code: number }[]> = {
    anger: [],
    sessions: [],
    questions: [],
  }

  for (const task of LABEL_TASKS) {
    const want = key[task]
    const ids = Object.keys(want)
    const got = labels[task]
    if (ids.length === 0) continue
    if (!isObj(got)) {
      issues.push(`labels/${task}.json is missing or is not a JSON object`)
      continue
    }
    const missing = ids.filter((id) => !(id in got))
    if (missing.length)
      issues.push(`${task}: ${missing.length} id(s) have no label (${few(missing)})`)
    const unknown = Object.keys(got).filter((id) => !(id in want))
    if (unknown.length) issues.push(`${task}: ${unknown.length} unknown id(s) (${few(unknown)})`)
    const allowed = taskCodes(task)
    const bad = ids.filter(
      (id) => id in got && (typeof got[id] !== 'string' || !allowed.includes(got[id])),
    )
    if (bad.length)
      issues.push(
        `${task}: ${bad.length} label(s) are not codes from codes.json ${TASK_SECTION[task]} (${few(bad)})`,
      )
    for (const id of ids) {
      const code = got[id]
      if (typeof code !== 'string' || !allowed.includes(code)) continue
      const k = want[id] ?? {}
      if (k.canary !== undefined) {
        canaryTotal++
        if (k.canary === code) canaryRight++
      } else real[task].push({ id, code: codeId(task, code) ?? 0 })
    }
  }

  // verdict + axes
  const v = labels.verdict
  const verdictFile = input.verdictFile ?? 'labels/verdict.json'
  let verdicts: string[] = []
  const axes: [number, number] = [500, 500]
  if (!isObj(v)) issues.push('labels/verdict.json is missing or is not a JSON object')
  else {
    const vs = v.verdicts
    if (!Array.isArray(vs) || vs.length !== 3 || !vs.every((s) => typeof s === 'string'))
      issues.push(
        `verdicts refused [rule: count]: "verdicts" must be an array of exactly 3 strings. Next: rewrite "verdicts" in ${verdictFile}, then run finalize again.`,
      )
    else {
      verdicts = vs.map((s) => s.normalize('NFC').trim())
      const repos = repoTerms(input.repoNames)
      verdicts.forEach((s, i) => {
        const p = verdictProblem(s, repos)
        if (p) issues.push(verdictIssue(i, p, verdictFile))
      })
    }
    const ax = isObj(v.axes) ? v.axes : {}
    ;(['feeling', 'judging'] as Axis[]).forEach((axis, i) => {
      const p = axisPermille(axis, ax[axis])
      if (p === undefined) issues.push(`verdict: axes.${axis} is not a valid ${axis} code`)
      else axes[i] = p
    })
    for (const [field, want] of [
      ['sentences', key.verdict.sentences],
      ['profiles', key.verdict.profiles],
    ] as const) {
      const got = isObj(v[field]) ? v[field] : {}
      const ids = Object.keys(want)
      const missing = ids.filter((id) => !(id in got))
      if (missing.length)
        issues.push(
          `verdict: ${field} has ${missing.length} id(s) without a label (${few(missing)})`,
        )
      for (const id of ids) {
        if (!(id in got)) continue
        canaryTotal++
        if (got[id] === want[id]) canaryRight++
      }
    }
  }

  if (issues.length) return { ok: false, issues }
  const canary = canaryTotal === 0 ? 1000 : Math.floor((canaryRight * 1000) / canaryTotal)
  if (canary < MIN_CANARY)
    return {
      ok: false,
      issues: [
        `${QUALITY_MESSAGE}: canary accuracy ${Math.round(canary / 10)}% < ${MIN_CANARY / 10}%`,
      ],
    }

  const anger = counts(real.anger.map((r) => r.code))
  const hours = new Array<number>(24).fill(0)
  const cross = new Map<number, number[]>()
  for (const r of real.anger) {
    if (r.code === 0) continue
    const h = key.anger[r.id]?.hour ?? 0
    hours[h]!++
    const row = cross.get(r.code) ?? new Array<number>(6).fill(0)
    row[Math.floor(h / 4)]!++
    cross.set(r.code, row)
  }
  const collab = counts(real.sessions.map((r) => r.code))
  const angerQuote = pickAngerQuote(anger, real.anger, key)
  const collabExamples: CollabExample[] = []
  for (const [code] of collab) {
    const best = real.sessions
      .filter((r) => r.code === code)
      .map((r) => key.sessions[r.id]?.session)
      .filter((m): m is [number, number, number, number, number] => m !== undefined)
      .sort((a, b) => b[3] - a[3] || b[2] - a[2] || a[0] - b[0])[0]
    if (best) collabExamples.push([code, [best[0], best[1]], best[2], best[3], best[4]] as const)
  }
  const data: SemanticModule = {
    [SemanticKey.anger]: anger,
    [SemanticKey.angerHours]: hours,
    [SemanticKey.angerCross]: [...cross.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([code, b]) => [code, b] as const),
    [SemanticKey.collab]: collab,
    [SemanticKey.questions]: counts(real.questions.map((r) => r.code)),
    [SemanticKey.verdicts]: verdicts,
    [SemanticKey.axes]: axes,
    [SemanticKey.samples]: [real.anger.length, real.sessions.length, real.questions.length],
    [SemanticKey.canary]: canary,
    ...(angerQuote ? { [SemanticKey.angerQuote]: angerQuote } : {}),
    ...(collabExamples.length ? { [SemanticKey.collabExamples]: collabExamples } : {}),
  }
  return { ok: true, data, canary }
}
