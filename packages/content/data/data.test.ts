import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { act1Copy } from '../copy/act1'
import { act2Copy } from '../copy/act2'
import { graphemes, type Json, type Schema, validate } from './schema-check'

// Schema and consistency tests for the A4a data tables and rubrics.

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8')
const readJson = <T = Json>(path: string): T => JSON.parse(read(path)) as T
const dict = <T = Json>(name: string): T => readJson<T>(`../../codec/dict/${name}.json`)

type Entry = { id: number; code: string; deprecated?: boolean; [k: string]: unknown }
const codes = dict<Record<string, { entries: Entry[] }>>('codes')
const liveCodes = (section: string): string[] =>
  codes[section]!.entries.filter((e) => !e.deprecated).map((e) => e.code)

const copyText = (deck: Record<string, { text: string }>, key: string, prefix: string): string => {
  const name = key.replace(prefix, '')
  const entry = deck[name]
  if (!entry) throw new Error(`missing copy key ${key}`)
  return entry.text
}

describe.each(['tech-birth-years', 'commit-words', 'relationship', 'mbti', 'anger-copy'])(
  '%s.json',
  (name) => {
    it('matches its JSON Schema', () => {
      const schema = readJson<Schema>(`./${name}.schema.json`)
      const data = readJson(`./${name}.json`)
      expect(validate(schema, data)).toEqual([])
    })
  },
)

describe('tech-birth-years', () => {
  type Cmd = { id: number; name: string; year: number; source: string; ubiquitous?: boolean }
  type Lang = { id: number; key: string; year: number; source: string }
  const tby = readJson<{
    commands: Cmd[]
    languages: Lang[]
    dictVersions: { commands: number; languages: number }
  }>('./tech-birth-years.json')
  const commands = dict<{ version: number; entries: { id: number; name: string }[] }>('commands')
  const languages = dict<{
    version: number
    entries: { id: number; key: string; born: number | null }[]
  }>('languages')

  it('covers every command in the dictionary exactly once', () => {
    expect(tby.dictVersions.commands).toBe(commands.version)
    expect(tby.commands.map((c) => [c.id, c.name])).toEqual(
      commands.entries.map((e) => [e.id, e.name]),
    )
  })

  it('covers every language except other, with the dictionary birth year', () => {
    expect(tby.dictVersions.languages).toBe(languages.version)
    const expected = languages.entries.filter((e) => e.id !== 0).map((e) => [e.id, e.key, e.born])
    expect(tby.languages.map((l) => [l.id, l.key, l.year])).toEqual(expected)
  })

  it('has a source URL for every value', () => {
    for (const row of [...tby.commands, ...tby.languages])
      expect(row.source).toMatch(/^https:\/\/\S+$/)
  })

  it('keeps the culprits from the PLAN example in the weighted set', () => {
    const byName = new Map(tby.commands.map((c) => [c.name, c]))
    expect(byName.get('make')).toMatchObject({ year: 1976 })
    expect(byName.get('vim')).toMatchObject({ year: 1992 })
    expect(byName.get('make')!.ubiquitous).toBeUndefined()
    expect(byName.get('cd')!.ubiquitous).toBe(true)
  })

  it('reproduces the documented weighting example', () => {
    const year = (name: string) => tby.commands.find((c) => c.name === name)!.year
    const lang = (key: string) => tby.languages.find((l) => l.key === key)!.year
    const items = [
      { label: 'git', w: 0.5 * 0.6, y: year('git') },
      { label: 'make', w: 0.5 * 0.2, y: year('make') },
      { label: 'vim', w: 0.5 * 0.2, y: year('vim') },
      { label: 'typescript', w: 0.5 * 0.7, y: lang('typescript') },
      { label: 'c', w: 0.5 * 0.3, y: lang('c') },
    ]
    const mean = items.reduce((s, i) => s + i.w * i.y, 0)
    expect(Math.round(mean)).toBe(1998)
    const culprits = items
      .map((i) => ({ ...i, pull: i.w * (mean - i.y) }))
      .filter((i) => i.pull > 0)
      .sort((a, b) => b.pull - a.pull || a.y - b.y)
      .slice(0, 2)
      .map((i) => i.label)
    expect(culprits).toEqual(['c', 'make'])
  })
})

describe('commit-words', () => {
  type Word = { word: string; lang: 'en' | 'zh'; category: string }
  const { words } = readJson<{ words: Word[] }>('./commit-words.json')

  it('has about 150 unique words', () => {
    expect(words.length).toBeGreaterThanOrEqual(130)
    expect(words.length).toBeLessThanOrEqual(170)
    expect(new Set(words.map((w) => w.word)).size).toBe(words.length)
  })

  it('includes the words the spec names', () => {
    const set = new Set(words.map((w) => w.word))
    for (const w of ['fix', 'wip', 'typo', 'revert', 'refactor', 'feat'])
      expect(set.has(w)).toBe(true)
  })

  it('has English and Chinese words in every category', () => {
    for (const category of ['fix', 'feature', 'chore', 'emotion']) {
      for (const lang of ['en', 'zh']) {
        expect(
          words.filter((w) => w.category === category && w.lang === lang).length,
        ).toBeGreaterThanOrEqual(3)
      }
    }
  })

  it('keeps English words as lowercase tokens and Chinese words as CJK', () => {
    for (const w of words) {
      if (w.lang === 'en') expect(w.word).toMatch(/^[a-z0-9]+$/)
      else expect(w.word).toMatch(/^\p{Script=Han}+$/u)
    }
  })
})

type Rule = {
  id: number
  code: string
  priority: number
  copy: { name: string; why: string }
  evidence: { placeholder: string } | null
  gates: { feature: string; op: '>=' | '<='; value: number }[]
  scales: { feature: string; lo: number; hi: number; weight: number }[]
  examples: { features: Record<string, number>; strength: number }[]
}

function strength(rule: Rule, f: Record<string, number>): number {
  for (const g of rule.gates) {
    const v = f[g.feature]!
    if (!(g.op === '>=' ? v >= g.value : v <= g.value)) return 0
  }
  let num = 0
  let den = 0
  for (const s of rule.scales) {
    const t = Math.min(1, Math.max(0, (f[s.feature]! - s.lo) / (s.hi - s.lo)))
    num += s.weight * t
    den += s.weight
  }
  return Math.round((1000 * num) / den)
}

describe.each([{ file: 'relationship', list: 'types', section: 'relationship' }])(
  '$file rules',
  ({ file, list, section }) => {
    const doc = readJson<Record<string, unknown>>(`./${file}.json`)
    const rules = doc[list] as Rule[]
    const features = doc.features as Record<string, unknown>

    it('covers every live code in codes.json with the same ids', () => {
      const live = codes[section]!.entries.filter((e) => !e.deprecated)
      expect(rules.map((r) => [r.id, r.code]).sort()).toEqual(
        live.map((e) => [e.id, e.code]).sort(),
      )
    })

    it('uses unique priorities', () => {
      expect(new Set(rules.map((r) => r.priority)).size).toBe(rules.length)
    })

    it('only references defined features', () => {
      for (const r of rules) {
        for (const x of [...r.gates, ...r.scales]) expect(features).toHaveProperty(x.feature)
        for (const e of r.examples)
          for (const k of Object.keys(e.features)) expect(features).toHaveProperty(k)
      }
    })

    it('points at existing copy keys whose placeholder matches the evidence', () => {
      for (const r of rules) {
        copyText(act1Copy, r.copy.name, 'act1.')
        const why = copyText(act1Copy, r.copy.why, 'act1.')
        const placeholders = [...why.matchAll(/\{(\w+)\}/g)].map((m) => m[1])
        expect(placeholders).toEqual(r.evidence ? [r.evidence.placeholder] : [])
      }
    })

    it('reproduces every worked example', () => {
      for (const r of rules)
        for (const e of r.examples) expect(strength(r, e.features)).toBe(e.strength)
    })

    it('has at least one example above and one below the threshold', () => {
      const min = doc.minStrength as number
      for (const r of rules) {
        expect(r.examples.some((e) => e.strength >= min)).toBe(true)
        expect(r.examples.some((e) => e.strength < min)).toBe(true)
      }
    })
  },
)

describe('mbti', () => {
  type Axis = {
    code: string
    id: number
    low: string
    high: string
    threshold: { value: number; provisional: boolean; derivation: string }
  }
  type Type = {
    code: string
    nickname: string
    line: string
    copyKeys: { nickname: string; line: string }
  }
  const mbti = readJson<{ axes: Axis[]; types: Type[] }>('./mbti.json')

  it('has all 16 letter combinations once', () => {
    const all = ['H', 'L'].flatMap((a) =>
      ['D', 'A'].flatMap((b) => ['M', 'F'].flatMap((c) => ['I', 'J'].map((d) => a + b + c + d))),
    )
    expect(mbti.types.map((t) => t.code).sort()).toEqual(all.sort())
  })

  it('matches the copy deck nicknames and one-liners', () => {
    for (const t of mbti.types) {
      expect(copyText(act2Copy, t.copyKeys.nickname, 'act2.')).toBe(t.nickname)
      expect(copyText(act2Copy, t.copyKeys.line, 'act2.')).toBe(t.line)
    }
  })

  it('uses the axis letters from codes.json; a non-provisional threshold says how it was calibrated', () => {
    const axes = codes.axis!.entries as unknown as Axis[]
    expect(mbti.axes.map((a) => [a.id, a.code, a.low, a.high])).toEqual(
      axes.map((a) => [a.id, a.code, a.low, a.high]),
    )
    for (const a of mbti.axes)
      if (!a.threshold.provisional)
        expect(a.threshold.derivation).toMatch(
          /^calibrated \((synthetic|real), \d{4}-\d{2}-\d{2}\)/,
        )
  })
})

describe('anger-copy', () => {
  type Reason = { id: number; code: string; copyKey: string }
  const map = readJson<{ codesVersion: number; nonReasonKeys: string[]; reasons: Reason[] }>(
    './anger-copy.json',
  )
  const angerCodes = codes.anger!.entries
  const deck = act2Copy as Record<string, { text: string; max: number }>

  it('is built against the current codes.json', () => {
    expect(map.codesVersion).toBe((codes as unknown as { version: number }).version)
  })

  it('maps every non-OTHER anger code exactly once, with the codes.json id', () => {
    const expected = angerCodes.filter((e) => e.code !== 'OTHER').map((e) => [e.id, e.code])
    expect(map.reasons.map((r) => [r.id, r.code])).toEqual(expected)
  })

  it('points every code at its own existing copy key', () => {
    const keys = map.reasons.map((r) => r.copyKey)
    expect(new Set(keys).size).toBe(keys.length)
    for (const k of keys) copyText(deck, k, 'act2.')
  })

  it('gives every anger reason key in the copy deck a code', () => {
    const reasonKeys = Object.keys(deck)
      .filter((k) => /^anger[A-Z]/.test(k) && !map.nonReasonKeys.includes(k))
      .map((k) => `act2.${k}`)
      .sort()
    expect(map.reasons.map((r) => r.copyKey).sort()).toEqual(reasonKeys)
    for (const k of map.nonReasonKeys) expect(deck).toHaveProperty(k)
  })

  it('keeps every reason line short enough for the quote frame', () => {
    const quoteMax = deck.angerQuote!.max
    const frame = graphemes(deck.angerQuote!.text.replace('{reason}', ''))
    for (const r of map.reasons) {
      const text = copyText(deck, r.copyKey, 'act2.')
      expect(graphemes(text) + frame, r.copyKey).toBeLessThanOrEqual(quoteMax)
    }
  })

  it('anger.md cites the same copy key for every code', () => {
    const md = read('./rubrics/anger.md')
    for (const r of map.reasons) {
      const row = md
        .split('\n')
        .find((l) => new RegExp(`\\|\\s*\`${r.code}\`\\s*\\|\\s*${r.id}\\s*\\|`).test(l))
      expect(row, r.code).toBeDefined()
      expect(row).toContain(`\`${r.copyKey}\``)
    }
  })
})

describe('rubrics', () => {
  const canarySchema = readJson<Schema>('./rubrics/canaries.schema.json')
  const block = (md: string, tag: string): Json => {
    const m = md.match(new RegExp('```json ' + tag + '\\n([\\s\\S]*?)\\n```'))
    if (!m) throw new Error(`no json ${tag} block`)
    return JSON.parse(m[1]!) as Json
  }
  const atLeastThreeEach = (items: { code: string }[], expected: string[]) => {
    for (const code of expected)
      expect(items.filter((i) => i.code === code).length, code).toBeGreaterThanOrEqual(3)
    for (const i of items) expect(expected).toContain(i.code)
  }
  const uniqueIds = (items: { id: string }[]) =>
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length)

  it.each([
    { file: 'anger', section: 'anger', def: 'message' },
    { file: 'questions', section: 'question', def: 'message' },
    { file: 'collab', section: 'collab', def: 'session' },
  ])('$file.md canaries cover every code at least three times', ({ file, section, def }) => {
    const md = read(`./rubrics/${file}.md`)
    const canaries = block(md, 'canaries')
    expect(validate(canarySchema, canaries, { $ref: `#/$defs/${def}` })).toEqual([])
    const items = canaries as { id: string; code: string }[]
    uniqueIds(items)
    atLeastThreeEach(items, liveCodes(section))
    for (const code of liveCodes(section)) expect(md).toContain(`\`${code}\``)
  })

  it('anger.md only cites copy keys that exist', () => {
    const md = read('./rubrics/anger.md')
    const keys = [...md.matchAll(/`act2\.(\w+)`/g)].map((m) => m[1]!)
    expect(keys.length).toBeGreaterThan(0)
    for (const k of keys) expect(act2Copy).toHaveProperty(k)
  })

  it('collab.md cites the copy keys of all seven styles', () => {
    const md = read('./rubrics/collab.md')
    for (const k of [...md.matchAll(/`act2\.(\w+)`/g)].map((m) => m[1]!))
      expect(act2Copy).toHaveProperty(k)
  })

  it('questions.md has a lexicon for why, confirm and override', () => {
    const lex = block(read('./rubrics/questions.md'), 'lexicon') as Record<
      string,
      { payload: string; zh: string[]; en: string[] }
    >
    expect(Object.keys(lex)).toEqual(['why', 'confirm', 'override'])
    expect(lex.why!.payload).toBe('agent 15')
    expect(lex.confirm!.payload).toBe('agent 16')
    expect(lex.override!.payload).toBe('agent 17')
    for (const l of Object.values(lex)) expect(l.zh.length + l.en.length).toBeGreaterThanOrEqual(3)
  })

  it('verdict.md canaries are consistent with the 40-grapheme rule', () => {
    const md = read('./rubrics/verdict.md')
    const items = block(md, 'canaries') as {
      id: string
      text: string
      verdict: string
      reason: string
    }[]
    expect(validate(canarySchema, items as unknown as Json, { $ref: '#/$defs/verdict' })).toEqual(
      [],
    )
    uniqueIds(items)
    atLeastThreeEach(
      items.map((i) => ({ code: i.reason })),
      ['OK', 'TOO_LONG', 'NAMES', 'LINK', 'ATTACK'],
    )
    for (const i of items) {
      expect(i.verdict === 'PASS').toBe(i.reason === 'OK')
      if (i.reason === 'TOO_LONG') expect(graphemes(i.text)).toBeGreaterThan(40)
      else expect(graphemes(i.text)).toBeLessThanOrEqual(40)
      if (i.reason === 'OK') expect(i.text).not.toMatch(/https?:|@|⟦|\//)
    }
    expect(md).toContain('那麼，就由你帶著問題來吧')
  })
})
