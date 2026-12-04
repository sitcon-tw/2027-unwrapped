// A small checker for the JSON Schema keywords the data schemas use (no validator dependency).
// Unknown keywords throw, so a schema can never silently rely on something unchecked.

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json }
export type Schema = { [key: string]: Json }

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
  'minItems',
  'maxItems',
])

const isObject = (v: Json | undefined): v is { [key: string]: Json } =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const typeOf = (v: Json): string => {
  if (v === null) return 'null'
  if (Array.isArray(v)) return 'array'
  if (typeof v === 'number') return Number.isInteger(v) ? 'integer' : 'number'
  return typeof v
}

const graphemes = (s: string): number =>
  [...new Intl.Segmenter('zh-Hant', { granularity: 'grapheme' }).segment(s)].length

export function validate(root: Schema, value: Json, schema: Schema = root, path = '$'): string[] {
  for (const key of Object.keys(schema)) {
    if (!SUPPORTED.has(key)) throw new Error(`unsupported schema keyword ${key} at ${path}`)
  }
  if (typeof schema.$ref === 'string') {
    const name = schema.$ref.replace('#/$defs/', '')
    const defs = root.$defs as { [key: string]: Schema } | undefined
    const target = defs?.[name]
    if (!target) throw new Error(`unresolved $ref ${schema.$ref}`)
    return validate(root, value, target, path)
  }
  const errors: string[] = []
  const t = typeOf(value)
  if (schema.type !== undefined) {
    const allowed = Array.isArray(schema.type) ? schema.type : [schema.type]
    const ok = allowed.some((a) => a === t || (a === 'number' && t === 'integer'))
    if (!ok) return [`${path}: expected ${allowed.map(String).join('|')}, got ${t}`]
  }
  if (schema.const !== undefined && JSON.stringify(schema.const) !== JSON.stringify(value)) {
    errors.push(`${path}: expected const ${JSON.stringify(schema.const)}`)
  }
  if (
    Array.isArray(schema.enum) &&
    !schema.enum.some((e) => JSON.stringify(e) === JSON.stringify(value))
  ) {
    errors.push(`${path}: ${JSON.stringify(value)} not in enum`)
  }
  if (typeof value === 'number') {
    if (typeof schema.minimum === 'number' && value < schema.minimum)
      errors.push(`${path}: < ${schema.minimum}`)
    if (typeof schema.maximum === 'number' && value > schema.maximum)
      errors.push(`${path}: > ${schema.maximum}`)
  }
  if (typeof value === 'string') {
    const n = graphemes(value)
    if (typeof schema.minLength === 'number' && n < schema.minLength)
      errors.push(`${path}: shorter than ${schema.minLength}`)
    if (typeof schema.maxLength === 'number' && n > schema.maxLength)
      errors.push(`${path}: longer than ${schema.maxLength}`)
    if (typeof schema.pattern === 'string' && !new RegExp(schema.pattern, 'u').test(value)) {
      errors.push(`${path}: does not match ${schema.pattern}`)
    }
  }
  if (Array.isArray(value)) {
    if (typeof schema.minItems === 'number' && value.length < schema.minItems)
      errors.push(`${path}: fewer than ${schema.minItems} items`)
    if (typeof schema.maxItems === 'number' && value.length > schema.maxItems)
      errors.push(`${path}: more than ${schema.maxItems} items`)
    const items = schema.items
    if (isObject(items)) {
      value.forEach((item, i) => errors.push(...validate(root, item, items, `${path}[${i}]`)))
    }
  }
  if (isObject(value)) {
    const props = (isObject(schema.properties) ? schema.properties : {}) as {
      [key: string]: Schema
    }
    if (Array.isArray(schema.required)) {
      for (const r of schema.required)
        if (typeof r === 'string' && !(r in value)) errors.push(`${path}: missing ${r}`)
    }
    const extra = schema.additionalProperties
    for (const [k, v] of Object.entries(value)) {
      const p = props[k]
      if (p) errors.push(...validate(root, v, p, `${path}.${k}`))
      else if (schema.additionalProperties === false)
        errors.push(`${path}: unexpected property ${k}`)
      else if (isObject(extra)) errors.push(...validate(root, v, extra, `${path}.${k}`))
    }
  }
  return errors
}

export { graphemes }
