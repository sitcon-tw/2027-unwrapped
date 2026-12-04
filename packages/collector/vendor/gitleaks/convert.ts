// Converts the vendored upstream gitleaks.toml into JS-ready rules.
//
//   node vendor/gitleaks/convert.ts          (Node >= 23 runs this file directly)
//
// Writes src/leaks/rules.generated.json and vendor/gitleaks/REPORT.md. Both are committed; a test
// fails when they are stale. Go RE2 syntax is translated to JS RegExp source:
//
// - a leading (?i) with no case-sensitive region becomes the `i` flag;
// - any other inline flag ((?i) mid-pattern, (?i:...), (?-i:...)) is expanded by hand: letters in
//   case-insensitive regions become [aA] and classes gain the other case, so no RegExp modifiers
//   are needed (the collector bundle targets Node 20);
// - (?s) / (?s:...) turn `.` into [\s\S]; \z -> $, \A -> ^; (?P<n> -> (?<n>; [[:alnum:]] and
//   other POSIX classes are expanded; a `]` that opens a class is escaped.
//
// Anything else (\p{..}, (?m), \Q..\E, invalid JS) disables the rule and is listed in the report.

import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const TOML = join(HERE, 'gitleaks.toml')
const OUT_JSON = join(HERE, '..', '..', 'src', 'leaks', 'rules.generated.json')
const OUT_REPORT = join(HERE, 'REPORT.md')
const VERSION = readFileSync(join(HERE, 'VERSION'), 'utf8').trim()

// ---------------------------------------------------------------------------------------- TOML

type TomlValue = string | number | boolean | TomlValue[]
type Table = Record<string, TomlValue>

interface Doc {
  root: Table
  allowlist: Table | undefined
  rules: { rule: Table; allowlists: Table[] }[]
}

/** Minimal TOML reader for gitleaks.toml: tables, arrays of tables, strings, numbers, arrays. */
export function parseToml(text: string): Doc {
  const doc: Doc = { root: {}, allowlist: undefined, rules: [] }
  let cur: Table = doc.root
  let i = 0
  const n = text.length
  const skipWs = (nl: boolean) => {
    for (;;) {
      const c = text[i]
      if (c === ' ' || c === '\t' || c === '\r' || (nl && c === '\n')) i++
      else if (c === '#') while (i < n && text[i] !== '\n') i++
      else return
    }
  }
  const value = (): TomlValue => {
    skipWs(false)
    if (text.startsWith("'''", i)) {
      const end = text.indexOf("'''", i + 3)
      let s = text.slice(i + 3, end)
      if (s.startsWith('\n')) s = s.slice(1)
      i = end + 3
      return s
    }
    const c = text[i]
    if (c === "'") {
      const end = text.indexOf("'", i + 1)
      const s = text.slice(i + 1, end)
      i = end + 1
      return s
    }
    if (c === '"') {
      let s = ''
      i++
      while (text[i] !== '"') {
        if (text[i] === '\\') {
          const e = text[i + 1]
          const map: Record<string, string> = { n: '\n', t: '\t', r: '\r', '"': '"', '\\': '\\' }
          if (e === 'u') {
            s += String.fromCharCode(parseInt(text.slice(i + 2, i + 6), 16))
            i += 6
            continue
          }
          s += map[e ?? ''] ?? e
          i += 2
        } else s += text[i++]
      }
      i++
      return s
    }
    if (c === '[') {
      i++
      const arr: TomlValue[] = []
      for (;;) {
        skipWs(true)
        if (text[i] === ']') {
          i++
          return arr
        }
        arr.push(value())
        skipWs(true)
        if (text[i] === ',') i++
      }
    }
    const m = /^[^\s,\]#]+/.exec(text.slice(i))
    if (!m) throw new Error(`bad value at ${i}`)
    i += m[0].length
    if (m[0] === 'true') return true
    if (m[0] === 'false') return false
    return Number(m[0])
  }
  while (i < n) {
    skipWs(true)
    if (i >= n) break
    if (text.startsWith('[[', i)) {
      const end = text.indexOf(']]', i)
      const name = text.slice(i + 2, end).trim()
      i = end + 2
      cur = {}
      if (name === 'rules') doc.rules.push({ rule: cur, allowlists: [] })
      else if (name === 'rules.allowlists') doc.rules[doc.rules.length - 1]?.allowlists.push(cur)
      else throw new Error(`unknown array table ${name}`)
      continue
    }
    if (text[i] === '[') {
      const end = text.indexOf(']', i)
      const name = text.slice(i + 1, end).trim()
      i = end + 1
      cur = {}
      if (name === 'allowlist') doc.allowlist = cur
      else if (name === 'rules.allowlist') doc.rules[doc.rules.length - 1]?.allowlists.push(cur)
      else throw new Error(`unknown table ${name}`)
      continue
    }
    const m = /^([A-Za-z0-9_-]+)\s*=/.exec(text.slice(i))
    if (!m?.[1]) throw new Error(`bad line at ${i}: ${text.slice(i, i + 40)}`)
    i += m[0].length
    cur[m[1]] = value()
  }
  return doc
}

// --------------------------------------------------------------------------------- RE2 -> JS

export class Unsupported extends Error {}

interface Flags {
  i: boolean
  s: boolean
}

const POSIX: Record<string, string> = {
  alnum: 'a-zA-Z0-9',
  alpha: 'a-zA-Z',
  digit: '0-9',
  lower: 'a-z',
  upper: 'A-Z',
  space: '\\t\\n\\v\\f\\r ',
  xdigit: '0-9a-fA-F',
  word: '\\w',
  punct: '!-\\/:-@\\[-`{-~',
  blank: ' \\t',
}

const isLetter = (c: string) => /^[A-Za-z]$/.test(c)
const other = (c: string) => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase())
const classChar = (c: string) => (/[\\\][[^-]/.test(c) ? '\\' + c : c)

/** Translate one class body starting after `[`; returns [js, next index]. */
function translateClass(p: string, start: number, ci: boolean): [string, number] {
  let i = start
  let neg = ''
  if (p[i] === '^') {
    neg = '^'
    i++
  }
  const items: string[] = []
  let first = true
  while (i < p.length && (p[i] !== ']' || first)) {
    first = false
    if (p.startsWith('[:', i)) {
      const end = p.indexOf(':]', i)
      const name = p.slice(i + 2, end)
      const neg2 = name.startsWith('^')
      const body = POSIX[neg2 ? name.slice(1) : name]
      if (!body || neg2) throw new Unsupported(`POSIX class [:${name}:]`)
      items.push(body)
      i = end + 2
      continue
    }
    let atom: string
    let lit: string | undefined
    if (p[i] === '\\') {
      const e = p[i + 1] ?? ''
      if (e === 'x') {
        if (p[i + 2] === '{') throw new Unsupported('\\x{...} escape')
        atom = p.slice(i, i + 4)
        lit = String.fromCharCode(parseInt(p.slice(i + 2, i + 4), 16))
        i += 4
      } else if ('pPQEzA'.includes(e)) {
        throw new Unsupported(`\\${e} in class`)
      } else if ('dDwWsSntrfv'.includes(e)) {
        atom = '\\' + e
        i += 2
      } else {
        atom = classChar(e)
        lit = e
        i += 2
      }
    } else {
      lit = p[i] ?? ''
      atom = classChar(lit)
      i++
    }
    // range?
    if (lit !== undefined && p[i] === '-' && p[i + 1] !== ']' && p[i + 1] !== undefined) {
      let hi: string
      let hiAtom: string
      if (p[i + 1] === '\\') {
        const e = p[i + 2] ?? ''
        if (e === 'x') {
          hiAtom = p.slice(i + 1, i + 5)
          hi = String.fromCharCode(parseInt(p.slice(i + 3, i + 5), 16))
          i += 5
        } else {
          hi = e
          hiAtom = classChar(e)
          i += 3
        }
      } else {
        hi = p[i + 1] as string
        hiAtom = classChar(hi)
        i += 2
      }
      items.push(`${atom}-${hiAtom}`)
      if (ci) {
        const lo = lit.charCodeAt(0)
        const up = hi.charCodeAt(0)
        // add the other case of every letter in the range, as sub-ranges
        for (const [a, z, d] of [
          [97, 122, -32],
          [65, 90, 32],
        ] as const) {
          const from = Math.max(lo, a)
          const to = Math.min(up, z)
          if (from <= to)
            items.push(
              `${String.fromCharCode(from + d)}-${String.fromCharCode(to + d)}`.replace(
                /^(.)-\1$/,
                '$1',
              ),
            )
        }
      }
      continue
    }
    items.push(atom)
    if (ci && lit !== undefined && isLetter(lit)) items.push(other(lit))
  }
  if (p[i] !== ']') throw new Unsupported('unterminated class')
  return [`[${neg}${items.join('')}]`, i + 1]
}

export interface Translated {
  source: string
  flags: string
}

/** Translate a Go RE2 pattern to JS RegExp source and flags. Throws Unsupported. */
export function translate(p: string): Translated {
  let body = p
  let flagI = false
  if (body.startsWith('(?i)') && !/\(\?-i[:)]|\(\?[a-z]*-[a-z]*i/.test(body)) {
    flagI = true
    body = body.slice(4)
  }
  const out: string[] = []
  const stack: Flags[] = []
  let f: Flags = { i: false, s: false }
  let i = 0
  const ciNow = () => f.i && !flagI
  while (i < body.length) {
    const c = body[i] as string
    if (c === '\\') {
      const e = body[i + 1] ?? ''
      if (e === 'z') out.push('$')
      else if (e === 'A') out.push('^')
      else if (e === 'p' || e === 'P' || e === 'Q' || e === 'E' || e === 'C')
        throw new Unsupported(`\\${e} escape`)
      else if (e === 'x' && body[i + 2] === '{') throw new Unsupported('\\x{...} escape')
      else if (e === 'x') {
        out.push(body.slice(i, i + 4))
        i += 4
        continue
      } else if (/[1-9]/.test(e)) throw new Unsupported('backreference')
      else out.push('\\' + e)
      i += 2
      continue
    }
    if (c === '[') {
      const [cls, next] = translateClass(body, i + 1, ciNow())
      out.push(cls)
      i = next
      continue
    }
    if (c === '(') {
      if (body[i + 1] === '?') {
        const named = /^\(\?P?<([A-Za-z_]\w*)>/.exec(body.slice(i))
        if (named) {
          stack.push({ ...f })
          out.push(`(?<${named[1]}>`)
          i += named[0].length
          continue
        }
        const fl = /^\(\?([a-zA-Z]*)(?:-([a-zA-Z]*))?(:|\))/.exec(body.slice(i))
        if (!fl) throw new Unsupported(`group syntax ${body.slice(i, i + 6)}`)
        const on = fl[1] ?? ''
        const off = fl[2] ?? ''
        for (const x of on + off) if (x !== 'i' && x !== 's') throw new Unsupported(`flag ${x}`)
        const next: Flags = {
          i: on.includes('i') ? true : off.includes('i') ? false : f.i,
          s: on.includes('s') ? true : off.includes('s') ? false : f.s,
        }
        if (flagI && off.includes('i')) throw new Unsupported('(?-i) inside an (?i) pattern')
        if (fl[3] === ')') f = next
        else {
          stack.push(f)
          f = next
          out.push('(?:')
        }
        i += fl[0].length
        continue
      }
      stack.push({ ...f })
      out.push('(')
      i++
      continue
    }
    if (c === ')') {
      f = stack.pop() ?? { i: false, s: false }
      out.push(')')
      i++
      continue
    }
    if (c === '.') {
      out.push(f.s ? '[\\s\\S]' : '.')
      i++
      continue
    }
    if (ciNow() && isLetter(c)) {
      // a letter followed by a quantifier still works: [aA]{2}
      out.push(`[${c.toLowerCase()}${c.toUpperCase()}]`)
      i++
      continue
    }
    out.push(c)
    i++
  }
  const source = out.join('')
  const flags = flagI ? 'i' : ''
  try {
    new RegExp(source, flags)
  } catch (e) {
    throw new Unsupported(`JS RegExp error: ${(e as Error).message}`)
  }
  return { source, flags }
}

// ---------------------------------------------------------------------------------- output

export interface JsPattern {
  s: string
  f: string
}
export interface JsAllowlist {
  target: 'secret' | 'match' | 'line'
  regexes: JsPattern[]
  stopwords: string[]
}
export interface JsRule {
  id: string
  regex: JsPattern
  secretGroup: number
  entropy: number
  keywords: string[]
  allowlists: JsAllowlist[]
}
export interface RulesFile {
  upstream: { repo: string; version: string; file: string; license: string }
  global: JsAllowlist
  rules: JsRule[]
  disabled: { id: string; reason: string }[]
  notes: { id: string; note: string }[]
}

const strs = (v: TomlValue | undefined): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []

export function convert(text: string): RulesFile {
  const doc = parseToml(text)
  const rules: JsRule[] = []
  const disabled: { id: string; reason: string }[] = []
  const notes: { id: string; note: string }[] = []

  const allow = (t: Table, ruleId: string): JsAllowlist | undefined => {
    const hasPaths = strs(t.paths).length > 0
    const hasCommits = strs(t.commits).length > 0
    const cond = typeof t.condition === 'string' ? t.condition.toUpperCase() : 'OR'
    if (cond === 'AND' && (hasPaths || hasCommits)) {
      notes.push({ id: ruleId, note: 'allowlist with condition AND on paths dropped (no paths)' })
      return undefined
    }
    const regexes: JsPattern[] = []
    for (const r of strs(t.regexes)) {
      try {
        const tr = translate(r)
        regexes.push({ s: tr.source, f: tr.flags })
      } catch (e) {
        notes.push({ id: ruleId, note: `allowlist regex dropped: ${(e as Error).message}` })
      }
    }
    const stopwords = strs(t.stopwords).map((s) => s.toLowerCase())
    if (regexes.length === 0 && stopwords.length === 0) return undefined
    const target = t.regexTarget === 'match' || t.regexTarget === 'line' ? t.regexTarget : 'secret'
    return { target, regexes, stopwords }
  }

  const global = (doc.allowlist && allow(doc.allowlist, '(global)')) ?? {
    target: 'secret' as const,
    regexes: [],
    stopwords: [],
  }

  for (const { rule, allowlists } of doc.rules) {
    const id = String(rule.id)
    if (typeof rule.regex !== 'string') {
      disabled.push({ id, reason: 'path-only rule (matches file names, not text)' })
      continue
    }
    if (typeof rule.path === 'string') {
      disabled.push({ id, reason: 'needs a file-path condition, which chat and shell text lack' })
      continue
    }
    let regex: Translated
    try {
      regex = translate(rule.regex)
    } catch (e) {
      disabled.push({ id, reason: (e as Error).message })
      continue
    }
    rules.push({
      id,
      regex: { s: regex.source, f: regex.flags },
      secretGroup: typeof rule.secretGroup === 'number' ? rule.secretGroup : 0,
      entropy: typeof rule.entropy === 'number' ? rule.entropy : 0,
      keywords: strs(rule.keywords).map((k) => k.toLowerCase()),
      allowlists: allowlists
        .map((a) => allow(a, id))
        .filter((a): a is JsAllowlist => a !== undefined),
    })
  }
  return {
    upstream: {
      repo: 'https://github.com/gitleaks/gitleaks',
      version: VERSION,
      file: 'config/gitleaks.toml',
      license: 'MIT, Copyright (c) 2019 Zachary Rice (vendor/gitleaks/LICENSE)',
    },
    global,
    rules,
    disabled,
    notes,
  }
}

export function report(r: RulesFile, total: number): string {
  const lines = [
    '# gitleaks rule conversion report',
    '',
    `Generated by \`node vendor/gitleaks/convert.ts\` from gitleaks ${r.upstream.version} \`${r.upstream.file}\` (MIT).`,
    '',
    `- Rules upstream: ${total}`,
    `- Enabled: ${r.rules.length}`,
    `  - with the \`i\` flag (leading \`(?i)\`): ${r.rules.filter((x) => x.regex.f === 'i').length}`,
    `  - with inline case flags expanded by hand: ${r.rules.filter((x) => x.regex.f === '' && /\[[a-z][A-Z]\]/.test(x.regex.s)).length}`,
    `- Disabled: ${r.disabled.length}`,
    `- Global allowlist: ${r.global.regexes.length} regexes, ${r.global.stopwords.length} stopwords`,
    '',
    '## Disabled rules',
    '',
    '| rule | reason |',
    '| --- | --- |',
    ...r.disabled.map((d) => `| \`${d.id}\` | ${d.reason} |`),
    '',
    '## Notes',
    '',
    '| rule | note |',
    '| --- | --- |',
    ...r.notes.map((d) => `| \`${d.id}\` | ${d.note} |`),
    '',
  ]
  return lines.join('\n')
}

export function generate(): { json: string; report: string } {
  const text = readFileSync(TOML, 'utf8')
  const r = convert(text)
  const total = parseToml(text).rules.length
  return { json: JSON.stringify(r, null, 1) + '\n', report: report(r, total) }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const g = generate()
  writeFileSync(OUT_JSON, g.json)
  writeFileSync(OUT_REPORT, g.report)
  const head = g.report.split('\n').filter((l) => l.startsWith('- ') || l.startsWith('  - '))
  process.stdout.write(head.join('\n') + '\n')
}
