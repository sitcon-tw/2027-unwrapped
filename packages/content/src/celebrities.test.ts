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

  if (typeof schema.type === 'string') {
    const ok = schema.type === t || (schema.type === 'number' && t === 'integer')
    if (!ok) return [`${path}: expected ${schema.type}, got ${t}`]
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

interface Celebrity {
  id: string
  field: string
  gender: string
  region: string
  country: string
  living: boolean
  confidence: Record<(typeof TRAITS)[number], string>
  sources: Record<(typeof TRAITS)[number], { url: string }[]>
  notes?: Partial<Record<(typeof TRAITS)[number], string>>
  anecdote: string
}

const celebrities = (data as unknown as { celebrities: Celebrity[] }).celebrities

describe('celebrity schema checker', () => {
  it('rejects a broken profile', () => {
    const broken = structuredClone(data) as unknown as { celebrities: Record<string, Json>[] }
    const first = broken.celebrities[0]!
    ;(first.scores as Record<string, Json>).night = 9
    ;(first.confidence as Record<string, Json>).volume = 'low'
    delete first.notes
    first.anecdote = '一'.repeat(31)
    const errors = validate(broken, rootSchema)
    expect(errors.some((e) => e.includes('scores.night'))).toBe(true)
    expect(errors.some((e) => e.includes('missing notes'))).toBe(true)
    expect(errors.some((e) => e.includes('anecdote'))).toBe(true)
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

  it('backs every score with sources or a low-confidence note', () => {
    for (const c of celebrities) {
      for (const t of TRAITS) {
        const backed = c.confidence[t] === 'low' ? Boolean(c.notes?.[t]) : c.sources[t].length > 0
        expect(backed, `${c.id}.${t}`).toBe(true)
      }
    }
  })

  it('keeps anecdotes within 30 graphemes', () => {
    for (const c of celebrities) expect(graphemeLength(c.anecdote), c.id).toBeLessThanOrEqual(30)
  })

  it('meets the coverage rules', () => {
    expect(new Set(celebrities.map((c) => c.field))).toEqual(
      new Set(['programming', 'science', 'music', 'literature', 'art']),
    )
    expect(celebrities.filter((c) => c.gender === 'female').length).toBeGreaterThanOrEqual(14)
    expect(celebrities.some((c) => c.country === '臺灣')).toBe(true)
    expect(celebrities.some((c) => c.living)).toBe(true)
    expect(celebrities.some((c) => !c.living)).toBe(true)
  })
})
