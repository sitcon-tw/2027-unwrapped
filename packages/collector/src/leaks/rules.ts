// Secret scanner over the converted gitleaks rules (rules.generated.json, built by
// vendor/gitleaks/convert.ts) plus a few local rules gitleaks lacks.
//
// Order per text: keyword prefilter (lower-cased substring), then the regex, then entropy, then
// allowlists. Never validates a key against any provider.

import { createHash } from 'node:crypto'

import generated from './rules.generated.json' with { type: 'json' }

interface JsPattern {
  s: string
  f: string
}
interface JsAllowlist {
  target: 'secret' | 'match' | 'line'
  regexes: JsPattern[]
  stopwords: string[]
}
interface JsRule {
  id: string
  regex: JsPattern
  secretGroup: number
  entropy: number
  keywords: string[]
  allowlists: JsAllowlist[]
}

interface Allowlist {
  target: 'secret' | 'match' | 'line'
  regexes: RegExp[]
  stopwords: string[]
}

export interface Rule {
  id: string
  re: RegExp
  secretGroup: number
  entropy: number
  keywords: string[]
  allowlists: Allowlist[]
}

/** Upstream version and license of the vendored rules. */
export const GITLEAKS = generated.upstream

/** Rules not in gitleaks (DB_URL in codes.json `leakType` has no upstream rule). */
const LOCAL_RULES: JsRule[] = [
  {
    id: 'local-db-connection-string',
    regex: {
      s: '\\b(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\\+srv)?|rediss?|amqps?|mssql|sqlserver)://[^\\s:/@\'"`]{1,64}:([^\\s:/@\'"`]{3,128})@[^\\s/\'"`]{2,}',
      f: 'i',
    },
    secretGroup: 1,
    entropy: 0,
    keywords: ['://'],
    allowlists: [
      {
        target: 'secret',
        regexes: [
          {
            s: '^(?:pass(?:word)?|pwd|secret|changeme|change_me|example|test|xxx+|\\*+|\\$\\{?[\\w.]+\\}?|<[^>]+>|\\{\\{[^}]+\\}\\})$',
            f: 'i',
          },
        ],
        stopwords: [],
      },
    ],
  },
]

const compileAllow = (a: JsAllowlist): Allowlist => ({
  target: a.target,
  regexes: a.regexes.map((r) => new RegExp(r.s, r.f)),
  stopwords: a.stopwords,
})

const compile = (r: JsRule): Rule => ({
  id: r.id,
  re: new RegExp(r.regex.s, r.regex.f + 'g'),
  secretGroup: r.secretGroup,
  entropy: r.entropy,
  keywords: r.keywords,
  allowlists: r.allowlists.map(compileAllow),
})

let cache: { rules: Rule[]; global: Allowlist } | undefined

/** Compiled rules (generic-api-key last, so specific rules win overlaps). */
export function rules(): { rules: Rule[]; global: Allowlist } {
  if (!cache) {
    const all = [...(generated.rules as JsRule[]), ...LOCAL_RULES].map(compile)
    all.sort((a, b) => Number(a.id === 'generic-api-key') - Number(b.id === 'generic-api-key'))
    cache = { rules: all, global: compileAllow(generated.global as JsAllowlist) }
  }
  return cache
}

/** Shannon entropy in bits per character, as gitleaks computes it. */
export function shannon(s: string): number {
  if (!s) return 0
  const counts = new Map<string, number>()
  for (const c of s) counts.set(c, (counts.get(c) ?? 0) + 1)
  let h = 0
  const n = [...s].length
  for (const k of counts.values()) {
    const p = k / n
    h -= p * Math.log2(p)
  }
  return h
}

/** Official documentation example keys: flagged for Mostly Harmless, never counted. */
const EXAMPLE_KEYS = new Set([
  'AKIAIOSFODNN7EXAMPLE',
  'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
  'AKIAI44QH8DHBEXAMPLE',
  'je7MtGbClwBF/2Zp9Utk/h3yCo8nvbEXAMPLEKEY',
  'ASIAIOSFODNN7EXAMPLE',
])

/**
 * Example keys that secret scanners match on sight, kept as SHA-256 hex digests so this file
 * carries no literal (GitHub push protection blocks them even though they are public docs keys).
 */
const EXAMPLE_KEY_DIGESTS = new Set([
  // Stripe API docs: the secret test key used throughout the API reference examples.
  '2cafc0970149a84f3b9e62eaf169f36f59907a3b3e31f7b82e68c69cd27f7326',
  // Stripe API docs: the publishable test key paired with it.
  'b1471f544ceeea31333bde7e1ecbaad6eac0d4a749412ad29bd66ef895b81c6b',
  // Stripe API docs: the second secret test key in older API reference examples.
  'f2d6ca16515033e5dce14eba840b979d27b5cbae24bb3e5bf484339667f86397',
])

const sha256 = (s: string): string => createHash('sha256').update(s).digest('hex')

export function isExampleKey(secret: string): boolean {
  return (
    EXAMPLE_KEYS.has(secret) ||
    /EXAMPLE(?:KEY)?$/.test(secret) ||
    EXAMPLE_KEY_DIGESTS.has(sha256(secret))
  )
}

export interface Hit {
  rule: string
  /** The secret (capture group or whole match). Stays in memory only. */
  secret: string
  /** Span of the whole match in the scanned text. */
  start: number
  end: number
  /** Span of the secret itself. */
  secretStart: number
  secretEnd: number
  /** True for official documentation example keys (allowlists skipped for them). */
  example: boolean
}

function lineAround(text: string, start: number, end: number): string {
  const a = text.lastIndexOf('\n', start - 1) + 1
  const b = text.indexOf('\n', end)
  return text.slice(a, b === -1 ? text.length : b)
}

function allowed(a: Allowlist, secret: string, match: string, line: string): boolean {
  const target = a.target === 'match' ? match : a.target === 'line' ? line : secret
  if (a.regexes.some((r) => r.test(target))) return true
  const low = secret.toLowerCase()
  return a.stopwords.some((w) => low.includes(w))
}

function secretOf(m: RegExpExecArray, group: number): string {
  if (group > 0 && m[group]) return m[group]
  for (let g = 1; g < m.length; g++) if (m[g]) return m[g] as string
  return m[0]
}

/** Texts larger than this are not scanned (one tool result, one message). */
export const MAX_SCAN_CHARS = 1_000_000

/** Scan one text. Overlapping hits keep the first rule (generic-api-key comes last). */
export function scan(text: string): Hit[] {
  if (text.length === 0 || text.length > MAX_SCAN_CHARS) return []
  const lower = text.toLowerCase()
  const { rules: all, global } = rules()
  const hits: Hit[] = []
  for (const r of all) {
    if (r.keywords.length > 0 && !r.keywords.some((k) => lower.includes(k))) continue
    r.re.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = r.re.exec(text)) !== null) {
      if (m[0].length === 0) {
        r.re.lastIndex++
        continue
      }
      const secret = secretOf(m, r.secretGroup)
      const start = m.index
      const end = start + m[0].length
      const inner = Math.max(0, m[0].indexOf(secret))
      const span = {
        start,
        end,
        secretStart: start + inner,
        secretEnd: start + inner + secret.length,
      }
      if (hits.some((h) => start < h.end && end > h.start)) continue
      if (isExampleKey(secret)) {
        hits.push({ rule: r.id, secret, ...span, example: true })
        continue
      }
      if (r.entropy > 0 && shannon(secret) <= r.entropy) continue
      const line = lineAround(text, start, end)
      if (allowed(global, secret, m[0], line)) continue
      if (r.allowlists.some((a) => allowed(a, secret, m![0], line))) continue
      hits.push({ rule: r.id, secret, ...span, example: false })
    }
  }
  return hits.sort((a, b) => a.start - b.start)
}

/** Replace every hit in `text` with `mark`. */
export function redactSecrets(text: string, mark: string): string {
  const hits = scan(text)
  if (hits.length === 0) return text
  let out = ''
  let at = 0
  for (const h of hits) {
    out += text.slice(at, h.secretStart) + mark
    at = h.secretEnd
  }
  return out + text.slice(at)
}

/** True when `text` contains anything that looks like a secret (example keys included). */
export function hasSecret(text: string): boolean {
  return scan(text).length > 0
}
