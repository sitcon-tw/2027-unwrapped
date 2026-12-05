// F5 「這是你交出的全部資料」: the decoded payload as human-readable groups, one per module,
// dictionary ids turned back into names. Pure; the page only lays it out.

import {
  AgentKey,
  GitKey,
  GitReposKey,
  LeaksKey,
  MetaKey,
  type Payload,
  PayloadKey,
  SemanticKey,
  ShellKey,
} from '@unwrapped/codec'
import agentsDict from '@unwrapped/codec/dict/agents.json' with { type: 'json' }
import codesDict from '@unwrapped/codec/dict/codes.json' with { type: 'json' }
import commandsDict from '@unwrapped/codec/dict/commands.json' with { type: 'json' }
import languagesDict from '@unwrapped/codec/dict/languages.json' with { type: 'json' }
import modelsDict from '@unwrapped/codec/dict/models.json' with { type: 'json' }
import toolsDict from '@unwrapped/codec/dict/tools.json' with { type: 'json' }
import { act2Copy } from '@unwrapped/content/copy/act2'
import { flowCopy } from '@unwrapped/content/copy/flow'
import angerCopy from '@unwrapped/content/data/anger-copy.json' with { type: 'json' }

import type { LocalModule } from './modules'

type FlowKey = keyof typeof flowCopy

export interface NamedValue {
  name: string
  value: string
}

export type FieldValue =
  | { kind: 'number'; text: string }
  | { kind: 'list'; items: NamedValue[] }
  | { kind: 'histogram'; counts: number[] }
  | { kind: 'quotes'; items: string[] }

export interface DataField {
  label: FlowKey
  value: FieldValue
}

export interface DataGroup {
  module: LocalModule
  title: FlowKey
  /** `{from}–{to}` already filled in, or null when the source reported no range. */
  range: string | null
  fields: DataField[]
}

// ---------------------------------------------------------------------------
// Dictionaries

type Entry = { id: number; name: string }
const names = (entries: readonly Entry[]) => new Map(entries.map((e) => [e.id, e.name]))
const LANGUAGES = names(languagesDict.entries)
const COMMANDS = names(commandsDict.entries)
const MODELS = names(modelsDict.entries)
const TOOLS = names(toolsDict.entries)
const AGENTS = names(agentsDict.entries)

/** The dictionaries' generic name for id 0. */
const other = () => languagesDict.entries[0]?.name ?? 'Other'

type CodeEntry = { id: number; code: string; label?: string }
type LabelledSection = Exclude<keyof typeof codesDict, '$comment' | 'version' | 'axis'>

/**
 * Display name of a codes.json entry: its zh `label`. Raw codes (WHY, AWS) never reach the
 * screen; they stay in the collapsed raw JSON. Unknown ids fall back to the section's id-0 entry
 * ("其他"), else to the generic "Other" of the dictionaries.
 */
export function codeLabel(section: LabelledSection, id: number): string {
  const entries = (codesDict[section] as { entries: CodeEntry[] }).entries
  const hit = entries.find((e) => e.id === id) ?? entries.find((e) => e.id === 0)
  return hit?.label ?? other()
}

function codeOf(section: 'collab', id: number): string | null {
  const entries = (codesDict[section] as { entries: CodeEntry[] }).entries
  return entries.find((e) => e.id === id)?.code ?? null
}

const ANGER_TEXT = new Map(
  angerCopy.reasons.map((r) => {
    const key = r.copyKey.replace(/^act2\./, '') as keyof typeof act2Copy
    return [r.id, act2Copy[key]?.text ?? codeLabel('anger', r.id)]
  }),
)

const COLLAB_TEXT: Record<string, keyof typeof act2Copy> = {
  OUTSOURCE: 'collabOutsource',
  SUPERVISOR: 'collabSupervise',
  PAIR: 'collabPair',
  APPRENTICE: 'collabApprentice',
  FIREFIGHTER: 'collabFirefight',
  PLANNER: 'collabPlan',
  RUBBER_DUCK: 'collabRubberDuck',
}

export const languageLabel = (id: number) => LANGUAGES.get(id) ?? other()
/** Command names are dictionary ids only (D3-3); the validator rejects text names. */
export const commandLabel = (id: number) => COMMANDS.get(id) ?? String(id)
export const modelLabel = (id: number) => MODELS.get(id) ?? other()
export const toolLabel = (id: number) => TOOLS.get(id) ?? other()
export const angerLabel = (id: number) => ANGER_TEXT.get(id) ?? codeLabel('anger', id)
export function collabLabel(id: number): string {
  const code = codeOf('collab', id)
  const key = code ? COLLAB_TEXT[code] : undefined
  return key ? act2Copy[key].text : codeLabel('collab', id)
}
export const questionLabel = (id: number) => codeLabel('question', id)
export const leakTypeLabel = (id: number) => codeLabel('leakType', id)

/** Name of the agent that ran the semantic step; null for 0 (ran in a terminal). */
export function verdictAgentName(payload: Payload): string | null {
  const id = payload[PayloadKey.meta][MetaKey.agent]
  return id === 0 ? null : (AGENTS.get(id) ?? null)
}

// ---------------------------------------------------------------------------
// Formatting

const NUM = new Intl.NumberFormat('zh-TW')
const num = (n: number) => NUM.format(n)
const pct = (permille: number) => `${(permille / 10).toFixed(1)}%`
const number = (n: number): FieldValue => ({ kind: 'number', text: num(n) })

/** Day (days since 1970-01-01, local calendar date) → `M/D`. */
export function dayLabel(day: number): string {
  const d = new Date(day * 86_400_000)
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`
}

/** codes.json `source` ids feeding each module's date range. */
const SOURCES: Record<LocalModule, readonly number[]> = {
  git: [1],
  agent: [2, 3, 4, 8],
  shell: [5, 6, 7],
  semantic: [2, 4, 8],
  leaks: [2, 4, 5, 6, 7, 8],
}

function rangeOf(payload: Payload, module: LocalModule): string | null {
  const wanted = new Set(SOURCES[module])
  const ranges = payload[PayloadKey.meta][MetaKey.ranges].filter(([s]) => wanted.has(s))
  if (ranges.length === 0) return null
  const from = Math.min(...ranges.map((r) => r[1]))
  const to = Math.max(...ranges.map((r) => r[2]))
  return flowCopy.dataRange.text.replace('{from}', dayLabel(from)).replace('{to}', dayLabel(to))
}

/** 168 weekday×hour counts → 24 hourly totals. */
export function hourTotals(hourWeek: readonly number[]): number[] {
  const out = Array.from({ length: 24 }, () => 0)
  hourWeek.forEach((n, i) => {
    out[i % 24]! += n
  })
  return out
}

const list = <T>(rows: readonly T[], f: (row: T) => NamedValue): FieldValue => ({
  kind: 'list',
  items: rows.map(f),
})

// ---------------------------------------------------------------------------
// Groups

function gitGroup(p: Payload): DataGroup | null {
  const g = p[PayloadKey.git]
  if (!g) return null
  return {
    module: 'git',
    title: 'moduleGit',
    range: rangeOf(p, 'git'),
    fields: [
      { label: 'fieldCommits', value: number(g[GitKey.commits]) },
      { label: 'fieldActiveDays', value: number(g[GitKey.activeDays]) },
      {
        label: 'fieldLines',
        value: {
          kind: 'number',
          text: `+${num(g[GitKey.linesAdded])} / −${num(g[GitKey.linesDeleted])}`,
        },
      },
      {
        label: 'fieldLanguages',
        value: list(g[GitKey.languages], ([id, share]) => ({
          name: languageLabel(id),
          value: pct(share),
        })),
      },
      {
        label: 'fieldHourHistogram',
        value: { kind: 'histogram', counts: hourTotals(g[GitKey.hourWeek]) },
      },
      { label: 'fieldRepos', value: number(g[GitKey.repos][GitReposKey.active]) },
    ],
  }
}

function agentGroup(p: Payload): DataGroup | null {
  const a = p[PayloadKey.agent]
  if (!a) return null
  return {
    module: 'agent',
    title: 'moduleAgent',
    range: rangeOf(p, 'agent'),
    fields: [
      { label: 'fieldSessions', value: number(a[AgentKey.sessions]) },
      { label: 'fieldTurns', value: number(a[AgentKey.messages]) },
      { label: 'fieldWordsTyped', value: number(a[AgentKey.chars]) },
      { label: 'fieldQuestions', value: number(a[AgentKey.questions]) },
      { label: 'fieldInterrupts', value: number(a[AgentKey.interrupts]) },
      { label: 'fieldPlanMode', value: number(a[AgentKey.planSessions]) },
      {
        label: 'fieldModels',
        value: list(a[AgentKey.models], ([id, n]) => ({ name: modelLabel(id), value: num(n) })),
      },
      {
        label: 'fieldTools',
        value: list(a[AgentKey.tools], ([id, n]) => ({ name: toolLabel(id), value: num(n) })),
      },
      {
        label: 'fieldHourHistogram',
        value: { kind: 'histogram', counts: hourTotals(a[AgentKey.hourWeek]) },
      },
    ],
  }
}

function shellGroup(p: Payload): DataGroup | null {
  const s = p[PayloadKey.shell]
  if (!s) return null
  return {
    module: 'shell',
    title: 'moduleShell',
    range: rangeOf(p, 'shell'),
    fields: [
      {
        label: 'fieldTopCommands',
        value: list(s[ShellKey.top], ([ref, n]) => ({ name: commandLabel(ref), value: num(n) })),
      },
      {
        label: 'fieldTypos',
        value: list(s[ShellKey.typos], ([typed, intended, n]) => ({
          name: `${typed} → ${commandLabel(intended)}`,
          value: num(n),
        })),
      },
    ],
  }
}

function semanticGroup(p: Payload): DataGroup | null {
  const s = p[PayloadKey.semantic]
  if (!s) return null
  return {
    module: 'semantic',
    title: 'moduleSemantic',
    range: rangeOf(p, 'semantic'),
    fields: [
      {
        label: 'fieldAngerReasons',
        value: list(s[SemanticKey.anger], ([id, n]) => ({ name: angerLabel(id), value: num(n) })),
      },
      {
        label: 'fieldCollabTypes',
        value: list(s[SemanticKey.collab], ([id, n]) => ({ name: collabLabel(id), value: num(n) })),
      },
      {
        label: 'fieldQuestionTypes',
        value: list(s[SemanticKey.questions], ([id, n]) => ({
          name: questionLabel(id),
          value: num(n),
        })),
      },
      { label: 'fieldVerdicts', value: { kind: 'quotes', items: [...s[SemanticKey.verdicts]] } },
    ],
  }
}

function leaksGroup(p: Payload): DataGroup | null {
  const l = p[PayloadKey.leaks]
  if (!l) return null
  const byType = new Map<number, number>()
  for (const [type, , , , count] of l[LeaksKey.items]) {
    byType.set(type, (byType.get(type) ?? 0) + count)
  }
  const rows = [...byType].sort((a, b) => b[1] - a[1] || a[0] - b[0])
  return {
    module: 'leaks',
    title: 'moduleLeaks',
    range: rangeOf(p, 'leaks'),
    fields: [
      {
        label: 'fieldLeakTypes',
        value: list(rows, ([type, n]) => ({ name: leakTypeLabel(type), value: num(n) })),
      },
    ],
  }
}

/** Groups for the modules present in the payload, in prompt order. Off modules are absent. */
export function dataGroups(payload: Payload): DataGroup[] {
  return [gitGroup, agentGroup, shellGroup, semanticGroup, leaksGroup]
    .map((f) => f(payload))
    .filter((g): g is DataGroup => g !== null)
}

/**
 * The raw view: the string's `SC42.<version>` prefix on the first line, then the decoded
 * payload as JSON (integer keys exactly as in the string).
 */
export function rawView(payload: Payload, framed: string): { prefix: string; json: string } {
  const prefix = framed.split('.').slice(0, 2).join('.')
  return { prefix, json: JSON.stringify(payload, null, 2) }
}
