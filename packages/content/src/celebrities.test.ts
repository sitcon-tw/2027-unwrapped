import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { graphemeLength } from './define-copy'

// Validates data/celebrities.json against data/celebrities.schema.json with a small
// checker for the JSON Schema keywords the schema uses (no validator dependency).

type Json = null | boolean | number | string | Json[] | { [key: string]: Json }
type Schema = { [key: string]: Json }

const readJson = (name: string): Json =>
  JSON.parse(readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8')) as Json

const rootSchema = readJson('celebrities.schema.json') as Schema
const data = readJson('celebrities.json')

const isObject = (v: Json | undefined): v is { [key: string]: Json } =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const typeOf = (v: Json): string => {
  if (v === null) return 'null'
  if (Array.isArray(v)) return 'array'
  if (typeof v === 'number') return Number.isInteger(v) ? 'integer' : 'number'
  return typeof v
}

const SUPPORTED = new Set([
  '$schema',
  '$id',
  '$ref',
  '$defs',
  'title',
  'description',
  'type',
  'required',
  'properties',
  'additionalProperties',
  'items',
  'enum',
  'const',
  'minimum',
  'maximum',
  'minLength',
  'maxLength',
  'pattern',
  'format',
  'minItems',
  'maxItems',
  'allOf',
  'if',
  'then',
  'else',
])

function resolve(schema: Schema): Schema {
  const ref = schema.$ref
  if (typeof ref !== 'string') return schema
  const name = ref.replace('#/$defs/', '')
  const defs = rootSchema.$defs
  if (!isObject(defs) || !isObject(defs[name])) throw new Error(`unresolved $ref ${ref}`)
  return {
    ...defs[name],
    ...Object.fromEntries(Object.entries(schema).filter(([k]) => k !== '$ref')),
  }
}

function validate(value: Json, raw: Schema, path = '$'): string[] {
  const schema = resolve(raw)
  for (const key of Object.keys(schema)) {
    if (!SUPPORTED.has(key))
      throw new Error(`schema keyword ${key} at ${path} is not supported by this checker`)
  }
  const errors: string[] = []
  const err = (msg: string) => errors.push(`${path}: ${msg}`)
  const t = typeOf(value)

  const types = typeof schema.type === 'string' ? [schema.type] : schema.type
  if (Array.isArray(types)) {
    const ok = types.some((ty) => ty === t || (ty === 'number' && t === 'integer'))
    if (!ok)
      return [
        `${path}: expected ${types.map((ty) => JSON.stringify(ty).replaceAll('"', '')).join('|')}, got ${t}`,
      ]
  }
  if ('const' in schema && JSON.stringify(schema.const) !== JSON.stringify(value))
    err(`expected const ${JSON.stringify(schema.const)}`)
  if (
    Array.isArray(schema.enum) &&
    !schema.enum.some((e) => JSON.stringify(e) === JSON.stringify(value))
  ) {
    err(`${JSON.stringify(value)} not in enum`)
  }
  if (typeof value === 'number') {
    if (typeof schema.minimum === 'number' && value < schema.minimum)
      err(`< minimum ${schema.minimum}`)
    if (typeof schema.maximum === 'number' && value > schema.maximum)
      err(`> maximum ${schema.maximum}`)
  }
  if (typeof value === 'string') {
    const len = [...value].length
    if (typeof schema.minLength === 'number' && len < schema.minLength)
      err(`shorter than ${schema.minLength}`)
    if (typeof schema.maxLength === 'number' && len > schema.maxLength)
      err(`longer than ${schema.maxLength}`)
    if (typeof schema.pattern === 'string' && !new RegExp(schema.pattern, 'u').test(value))
      err(`does not match ${schema.pattern}`)
    if (schema.format === 'uri' && !URL.canParse(value)) err('not a URI')
  }
  if (Array.isArray(value)) {
    if (typeof schema.minItems === 'number' && value.length < schema.minItems)
      err(`fewer than ${schema.minItems} items`)
    if (typeof schema.maxItems === 'number' && value.length > schema.maxItems)
      err(`more than ${schema.maxItems} items`)
    if (isObject(schema.items))
      value.forEach((v, i) => errors.push(...validate(v, schema.items as Schema, `${path}[${i}]`)))
  }
  if (isObject(value)) {
    if (Array.isArray(schema.required)) {
      for (const k of schema.required)
        if (typeof k === 'string' && !(k in value)) err(`missing ${k}`)
    }
    const props = isObject(schema.properties) ? schema.properties : {}
    for (const [k, v] of Object.entries(value)) {
      if (isObject(props[k])) errors.push(...validate(v, props[k], `${path}.${k}`))
      else if (schema.additionalProperties === false) err(`unexpected property ${k}`)
    }
  }
  if (Array.isArray(schema.allOf)) {
    for (const sub of schema.allOf) if (isObject(sub)) errors.push(...validate(value, sub, path))
  }
  if (isObject(schema.if)) {
    const branch = validate(value, schema.if, path).length === 0 ? schema.then : schema.else
    if (isObject(branch)) errors.push(...validate(value, branch, path))
  }
  return errors
}

const TRAITS = ['night', 'burst', 'volume', 'iterate', 'breadth', 'collab'] as const

type Trait = (typeof TRAITS)[number]

interface Celebrity {
  id: string
  field: string
  gender: string
  region: string
  country: string
  living: boolean
  scores: Record<Trait, number | null>
  confidence: Record<Trait, string>
  sources: Record<Trait, { url: string; summary: string }[]>
  notes?: Partial<Record<Trait, string>>
  era: string
  anecdote: string
  anecdote_source: { url: string; summary: string }[]
}

const celebrities = (data as unknown as { celebrities: Celebrity[] }).celebrities

describe('celebrity schema checker', () => {
  type Mutable = { celebrities: Record<string, Record<string, Json>>[] }
  const errorsAfter = (mutate: (c: Record<string, Record<string, Json>>) => void): string[] => {
    const copy = structuredClone(data) as unknown as Mutable
    const target = copy.celebrities.find((c) => (c.id as unknown) === 'andrej-karpathy')!
    mutate(target)
    return validate(copy, rootSchema)
  }

  it('rejects a broken profile', () => {
    const errors = errorsAfter((c) => {
      c.scores!.night = 9
      c.confidence!.volume = 'low'
      delete c.notes
      ;(c as Record<string, Json>).anecdote = '一'.repeat(31)
    })
    expect(errors.some((e) => e.includes('scores.night'))).toBe(true)
    expect(errors.some((e) => e.includes('missing notes'))).toBe(true)
    expect(errors.some((e) => e.includes('anecdote'))).toBe(true)
  })

  it('rejects a null score unless confidence is unknown', () => {
    const errors = errorsAfter((c) => {
      c.scores!.night = null
    })
    expect(errors.some((e) => e.includes('scores.night: expected integer'))).toBe(true)
  })

  it('rejects unknown confidence on a numeric score', () => {
    const errors = errorsAfter((c) => {
      c.confidence!.night = 'unknown'
      c.notes = { night: '測試用的說明文字' }
    })
    expect(errors.some((e) => e.includes('scores.night: expected null'))).toBe(true)
  })

  it('rejects an unknown score without a note, or with sources', () => {
    const noNote = errorsAfter((c) => {
      c.scores!.night = null
      c.confidence!.night = 'unknown'
      c.sources!.night = []
    })
    expect(noNote.some((e) => e.includes('missing notes'))).toBe(true)
    const withSource = errorsAfter((c) => {
      c.scores!.night = null
      c.confidence!.night = 'unknown'
      c.notes = { night: '測試用的說明文字' }
    })
    expect(withSource.some((e) => e.includes('sources.night: more than 0 items'))).toBe(true)
  })

  it('rejects a sourced score with no sources', () => {
    const errors = errorsAfter((c) => {
      c.sources!.burst = []
    })
    expect(errors.some((e) => e.includes('sources.burst: fewer than 1 items'))).toBe(true)
  })

  it('accepts a valid unknown score', () => {
    const errors = errorsAfter((c) => {
      c.scores!.night = null
      c.confidence!.night = 'unknown'
      c.sources!.night = []
      c.notes = { night: '測試用的說明文字' }
    })
    expect(errors).toEqual([])
  })
})

describe('celebrities.json', () => {
  it('passes celebrities.schema.json', () => {
    expect(validate(data, rootSchema)).toEqual([])
  })

  it('has 42 unique profiles', () => {
    expect(celebrities).toHaveLength(42)
    expect(new Set(celebrities.map((c) => c.id)).size).toBe(42)
  })

  it('cites a source for every known score and explains every unknown one', () => {
    for (const c of celebrities) {
      for (const t of TRAITS) {
        const id = `${c.id}.${t}`
        if (c.scores[t] === null) {
          expect(c.confidence[t], id).toBe('unknown')
          expect(c.notes?.[t], id).toBeTruthy()
        } else {
          expect(c.sources[t].length, id).toBeGreaterThan(0)
          if (c.confidence[t] === 'low') expect(c.notes?.[t], id).toBeTruthy()
        }
      }
    }
  })

  it('never falls back to a default 3', () => {
    for (const c of celebrities) {
      for (const t of TRAITS) expect(c.notes?.[t] ?? '', `${c.id}.${t}`).not.toContain('取中間值 3')
    }
  })

  it('keeps anecdotes within 30 graphemes', () => {
    for (const c of celebrities) expect(graphemeLength(c.anecdote), c.id).toBeLessThanOrEqual(30)
  })

  it('keeps UI-reachable text free of death, illness, attacks and politics', () => {
    const banned =
      /過世|去世|死|逝|病(?!毒)|醫院|療養|精神病|自殺|遇刺|刺殺|政治|選舉|失聰|耳聾|失明|結核|癌|臨終/u
    for (const c of celebrities) {
      const texts = [
        c.anecdote,
        ...c.anecdote_source.map((s) => s.summary),
        ...TRAITS.flatMap((t) => c.sources[t].map((s) => s.summary)),
        ...Object.values(c.notes ?? {}),
      ]
      for (const text of texts) expect(text, c.id).not.toMatch(banned)
    }
  })

  it('has no two identical score vectors', () => {
    const keys = celebrities.map((c) => TRAITS.map((t) => c.scores[t] ?? '-').join(' '))
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('gives everyone still alive an era ending in the 21st century', () => {
    for (const c of celebrities) if (c.living) expect(c.era, c.id).toMatch(/21 世紀$/u)
  })

  it('meets the coverage rules', () => {
    expect(new Set(celebrities.map((c) => c.field))).toEqual(
      new Set(['programming', 'science', 'music', 'literature', 'art']),
    )
    expect(celebrities.filter((c) => c.gender === 'female').length).toBeGreaterThanOrEqual(14)
    expect(celebrities.some((c) => c.country === '臺灣')).toBe(true)
    for (const region of ['非洲', '中東', '東南亞', '大洋洲'])
      expect(
        celebrities.some((c) => c.region === region),
        region,
      ).toBe(true)
    expect(celebrities.some((c) => c.living)).toBe(true)
    expect(celebrities.some((c) => !c.living)).toBe(true)
  })
})
