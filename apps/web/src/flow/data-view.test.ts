import { type Payload, PayloadKey } from '@unwrapped/codec'
import { describe, expect, it } from 'vitest'

import full from '../../../../packages/codec/test/vectors/full.json' with { type: 'json' }
import noAgent from '../../../../packages/codec/test/vectors/no-agent.json' with { type: 'json' }
import codesDict from '@unwrapped/codec/dict/codes.json' with { type: 'json' }

import {
  codeLabel,
  dataGroups,
  dayLabel,
  hourTotals,
  languageLabel,
  rawView,
  verdictAgentName,
} from './data-view'

const fullPayload = full.payload as unknown as Payload
const noAgentPayload = noAgent.payload as unknown as Payload

describe('dataGroups', () => {
  it('lists one group per module present, in prompt order', () => {
    expect(dataGroups(fullPayload).map((g) => g.module)).toEqual([
      'git',
      'agent',
      'shell',
      'semantic',
      'leaks',
    ])
    const present = [1, 2, 3, 4, 5].filter((k) => noAgentPayload[k as 1] !== undefined).length
    expect(dataGroups(noAgentPayload)).toHaveLength(present)
    expect(dataGroups(noAgentPayload).some((g) => g.module === 'agent')).toBe(false)
  })

  it('turns dictionary ids back into names', () => {
    const git = dataGroups(fullPayload).find((g) => g.module === 'git')!
    const langs = git.fields.find((f) => f.label === 'fieldLanguages')!.value
    expect(langs.kind).toBe('list')
    if (langs.kind !== 'list') return
    const first = fullPayload[PayloadKey.git]![7][0]![0]
    expect(langs.items[0]!.name).toBe(languageLabel(first))
    expect(langs.items[0]!.name).not.toMatch(/^\d+$/)
    const shell = dataGroups(fullPayload).find((g) => g.module === 'shell')!
    const top = shell.fields.find((f) => f.label === 'fieldTopCommands')!.value
    if (top.kind === 'list') expect(top.items.every((i) => !/^\d+$/.test(i.name))).toBe(true)
  })

  it('shows the verdicts as given (escaped by React, never parsed)', () => {
    const sem = dataGroups(fullPayload).find((g) => g.module === 'semantic')!
    const verdicts = sem.fields.find((f) => f.label === 'fieldVerdicts')!.value
    expect(verdicts).toEqual({ kind: 'quotes', items: fullPayload[PayloadKey.semantic]![5] })
  })

  it('gives each group a date range', () => {
    for (const g of dataGroups(fullPayload)) expect(g.range).toMatch(/^\d+\/\d+–\d+\/\d+$/)
  })
})

describe('no raw codes on screen', () => {
  // Sections whose ids the payload carries (cardKind's "A"/"B"/"C" would collide with the C
  // language, and never appears in a payload).
  const sections = [
    'anger',
    'collab',
    'question',
    'leakType',
    'leakSource',
    'leakLevel',
    'source',
    'module',
  ] as const
  const codes = new Set(sections.flatMap((k) => codesDict[k].entries.map((e) => e.code)))

  it('shows labels, never codes.json codes, in any group', () => {
    for (const payload of [fullPayload, noAgentPayload]) {
      for (const g of dataGroups(payload)) {
        for (const f of g.fields) {
          if (f.value.kind !== 'list') continue
          for (const item of f.value.items) expect(codes.has(item.name), item.name).toBe(false)
        }
      }
    }
  })

  it('labels question and leak types in zh from codes.json', () => {
    expect(codeLabel('question', 1)).toBe('為什麼')
    expect(codeLabel('leakType', 1)).toBe('AWS access key')
    expect(codeLabel('source', 1)).toBe('本機 git')
    expect(codeLabel('question', 999)).toBe(codeLabel('question', 0))
  })
})

describe('helpers', () => {
  it('folds the 168-bucket histogram into 24 hours', () => {
    const counts = Array.from({ length: 168 }, (_, i) => (i % 24 === 3 ? 1 : 0))
    const hours = hourTotals(counts)
    expect(hours).toHaveLength(24)
    expect(hours[3]).toBe(7)
  })

  it('formats days', () => {
    expect(dayLabel(20454)).toBe('1/1') // 2026-01-01
  })

  it('names the agent that judged, or nothing for a terminal run', () => {
    expect(verdictAgentName(fullPayload)).not.toBeNull()
    expect(verdictAgentName({ ...fullPayload, 0: { ...fullPayload[0], 1: 0 } })).toBeNull()
  })

  it('starts the raw view with the SC42 prefix', () => {
    expect(rawView(fullPayload, full.string).prefix).toBe('SC42.1')
  })
})
