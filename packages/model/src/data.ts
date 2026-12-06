// Read-only lookups over the codec dictionaries and the A4a content tables.

import agentsDict from '@unwrapped/codec/dict/agents.json' with { type: 'json' }
import codesDict from '@unwrapped/codec/dict/codes.json' with { type: 'json' }
import commandsDict from '@unwrapped/codec/dict/commands.json' with { type: 'json' }
import languagesDict from '@unwrapped/codec/dict/languages.json' with { type: 'json' }
import modelsDict from '@unwrapped/codec/dict/models.json' with { type: 'json' }
import toolsDict from '@unwrapped/codec/dict/tools.json' with { type: 'json' }
import celebritiesData from '@unwrapped/content/data/celebrities.json' with { type: 'json' }
import mbtiData from '@unwrapped/content/data/mbti.json' with { type: 'json' }
import relationshipData from '@unwrapped/content/data/relationship.json' with { type: 'json' }
import techData from '@unwrapped/content/data/tech-birth-years.json' with { type: 'json' }

import type { CelebrityFeature, FeatureScore } from './types'

const byId = <T extends { id: number }>(entries: readonly T[]): Map<number, T> =>
  new Map(entries.map((e) => [e.id, e]))

const agents = byId(agentsDict.entries)
const models = byId(modelsDict.entries)
const languages = byId(languagesDict.entries)
const commands = byId(commandsDict.entries)
const tools = byId(toolsDict.entries)

export const agentName = (id: number): string => agents.get(id)?.name ?? 'Other'
export const modelName = (id: number): string => models.get(id)?.name ?? 'Other'
export const languageName = (id: number): string => languages.get(id)?.name ?? 'Other'
/** languages.json `key`, e.g. 'typescript' (story 1.3's quip lookup). */
export const languageKey = (id: number): string => languages.get(id)?.key ?? 'other'
export const toolName = (id: number): string => tools.get(id)?.name ?? 'Other'
/** tools.json `key`, e.g. 'bash' (story 2.1's verb lookup). */
export const toolKey = (id: number): string => tools.get(id)?.key ?? 'other'
export const commandName = (id: number): string | null => commands.get(id)?.name ?? null

type CodeSection = { entries: { id: number; code: string }[] }
const codeMaps = new Map<string, Map<number, string>>()
/** Code string of a codes.json entry, e.g. code('anger', 1) = 'I_DIDNT_ASK'. */
export function code(section: keyof typeof codesDict, id: number): string {
  let m = codeMaps.get(section)
  if (!m) {
    const s = codesDict[section] as unknown as CodeSection
    m = new Map(s.entries.map((e) => [e.id, e.code]))
    codeMaps.set(section, m)
  }
  return m.get(id) ?? 'OTHER'
}

// ---------------------------------------------------------------- tech-birth-years

export interface TechYear {
  id: number
  name: string
  year: number
}
export const techCommands: Map<number, TechYear & { ubiquitous: boolean }> = new Map(
  techData.commands.map((c) => [
    c.id,
    {
      id: c.id,
      name: c.name,
      year: c.year,
      ubiquitous: 'ubiquitous' in c && c.ubiquitous === true,
    },
  ]),
)
export const techLanguages: Map<number, TechYear> = new Map(
  techData.languages.map((l) => [l.id, { id: l.id, name: languageName(l.id), year: l.year }]),
)
export const techWeighting = techData.weighting

// ---------------------------------------------------------------- rule tables

export interface Gate {
  feature: string
  op: string
  value: number
}
export interface Scale {
  feature: string
  lo: number
  hi: number
  weight: number
}
export interface RuleType {
  id: number
  code: string
  priority: number
  evidence: { placeholder: string; formula: string } | null
  gates: Gate[]
  scales: Scale[]
  examples?: { features: Record<string, number>; strength: number }[]
}
export interface RuleTable {
  minCommits: number
  minStrength: number
  types: RuleType[]
}

export const relationshipRules: RuleTable = {
  minCommits: relationshipData.minCommits,
  minStrength: relationshipData.minStrength,
  types: relationshipData.types,
}

// ---------------------------------------------------------------- persona

/** mbti.json scale `transform`: log10p1 is for heavy-tailed inputs (lengths, counts). */
export type ScaleTransform = 'identity' | 'log10p1'

export interface PersonaAxisRule {
  code: 'ENERGY' | 'DETAIL' | 'TONE' | 'PROCESS'
  low: string
  high: string
  order: number
  scales: {
    raw: string
    lo: number
    hi: number
    /** How the input and both ends are mapped before the linear scale. Absent = identity. */
    transform?: ScaleTransform
    weight: number
  }[]
  semantic: { field: string; weight: number } | null
  threshold: { value: number }
}
export const personaAxes: PersonaAxisRule[] = [...(mbtiData.axes as PersonaAxisRule[])].sort(
  (a, b) => a.order - b.order,
)
export const personaMinMessages: number = mbtiData.minMessages.value

// ---------------------------------------------------------------- celebrities

export interface Celebrity {
  id: string
  /** `name_en`: the name shown on the card and story 1.10 (no translated names). */
  name: string
  /** Display label, e.g. 數學家. `field`, `country` and `region` are internal only. */
  discipline: string
  era: string
  /** Sourced anecdote (story 1.10). */
  anecdote: string
  scores: Record<CelebrityFeature, FeatureScore>
}
export const celebrities: Celebrity[] = celebritiesData.celebrities.map((c) => ({
  id: c.id,
  name: c.name_en,
  discipline: c.discipline,
  era: c.era,
  anecdote: c.anecdote,
  scores: c.scores as Record<CelebrityFeature, FeatureScore>,
}))
