// Schema step of the SC42 v1 decoder (step 7): field ranges, dictionary ids, string lengths and
// the cross-field rules in docs/contracts/payload.md. Works on the decoded CBOR, whose maps are
// plain objects keyed by decimal strings (the payload.md "JSON representation").
//
// Ported from A0's reference validator, packages/model/fixtures/validate.ts. The codec cannot
// import it (model depends on codec), so test/validate-parity.test.ts checks that both agree.

import agents from '../dict/agents.json' with { type: 'json' }
import codes from '../dict/codes.json' with { type: 'json' }
import commands from '../dict/commands.json' with { type: 'json' }
import languages from '../dict/languages.json' with { type: 'json' }
import models from '../dict/models.json' with { type: 'json' }
import tools from '../dict/tools.json' with { type: 'json' }

export interface Issue {
  path: string
  message: string
}

type Json = unknown
type Check = (v: Json, path: string, out: Issue[]) => void

const ids = (d: { entries: { id: number }[] }): Set<number> => new Set(d.entries.map((e) => e.id))
const codeIds = (section: keyof typeof codes): Set<number> => {
  const s = codes[section] as { entries: { id: number }[] }
  return ids(s)
}

const DICT = {
  command: ids(commands),
  language: ids(languages),
  model: ids(models),
  tool: ids(tools),
  agent: ids(agents),
  anger: codeIds('anger'),
  collab: codeIds('collab'),
  question: codeIds('question'),
  leakType: codeIds('leakType'),
  leakSource: codeIds('leakSource'),
  leakLevel: codeIds('leakLevel'),
  source: codeIds('source'),
  module: codeIds('module'),
  shell: codeIds('shell'),
}

/**
 * Typo vocabulary (D3-3): generated from commands.json alone, so a typo in a payload is a
 * (dictionary command, slip) pair and never free text. For each of the first 200 commands:
 * every adjacent transposition, single deletion and single doubling, 2..24 characters, minus
 * strings that are dictionary commands; a variant reachable from several commands belongs to the
 * earlier one. The collector generates the same map (packages/collector/src/shell/typo.ts; a
 * collector test checks they are identical).
 */
export const TYPO_VOCABULARY: ReadonlyMap<string, number> = (() => {
  const names = new Set(commands.entries.map((e) => e.name))
  const vocab = new Map<string, number>()
  const add = (variant: string, id: number) => {
    if (variant.length < 2 || variant.length > 24) return
    if (names.has(variant) || vocab.has(variant)) return
    vocab.set(variant, id)
  }
  for (const { id, name } of commands.entries.slice(0, 200)) {
    if (name.length < 2) continue
    for (let i = 0; i + 1 < name.length; i++) {
      if (name[i] !== name[i + 1])
        add(name.slice(0, i) + name[i + 1] + name[i] + name.slice(i + 2), id)
    }
    for (let i = 0; i < name.length; i++) {
      add(name.slice(0, i) + name.slice(i + 1), id)
      add(name.slice(0, i + 1) + name.slice(i), id)
    }
  }
  return vocab
})()

// ----------------------------------------------------------------- primitives

const fail = (out: Issue[], path: string, message: string): void => {
  out.push({ path, message })
}

const int =
  (min: number, max: number): Check =>
  (v, p, out) => {
    if (typeof v !== 'number' || !Number.isSafeInteger(v))
      return fail(out, p, `expected integer, got ${JSON.stringify(v)}`)
    if (v < min || v > max) fail(out, p, `out of range ${min}..${max}: ${v}`)
  }
const uint = int(0, Number.MAX_SAFE_INTEGER)
const permille = int(0, 1000)
const offset = int(-720, 840)
const month = int(1, 12)
const bool: Check = (v, p, out) => {
  if (typeof v !== 'boolean') fail(out, p, 'expected bool')
}
const text =
  (min: number, max: number): Check =>
  (v, p, out) => {
    if (typeof v !== 'string') return fail(out, p, 'expected text')
    const bytes = new TextEncoder().encode(v).length
    if (bytes < min || bytes > max) fail(out, p, `text byte length ${bytes} outside ${min}..${max}`)
  }
const nullable =
  (c: Check): Check =>
  (v, p, out) => {
    if (v !== null) c(v, p, out)
  }
const dict =
  (name: keyof typeof DICT): Check =>
  (v, p, out) => {
    uint(v, p, out)
    if (typeof v === 'number' && !DICT[name].has(v)) fail(out, p, `unknown ${name} id ${v}`)
  }

const array =
  (item: Check, min = 0, max = Infinity): Check =>
  (v, p, out) => {
    if (!Array.isArray(v)) return fail(out, p, 'expected array')
    if (v.length < min || v.length > max)
      fail(out, p, `array length ${v.length} outside ${min}..${max}`)
    v.forEach((x, i) => item(x, `${p}/${i}`, out))
  }
const tuple =
  (...items: Check[]): Check =>
  (v, p, out) => {
    if (!Array.isArray(v)) return fail(out, p, 'expected array')
    if (v.length !== items.length)
      return fail(out, p, `expected ${items.length} items, got ${v.length}`)
    items.forEach((c, i) => c(v[i], `${p}/${i}`, out))
  }

/** Map with integer keys (JSON: decimal strings). `required` keys must exist; no unknown keys. */
const map =
  (fields: Record<number, Check>, optional: readonly number[] = []): Check =>
  (v, p, out) => {
    // Byte strings are objects too; the reference validator never sees them (JSON has none).
    if (typeof v !== 'object' || v === null || Array.isArray(v) || ArrayBuffer.isView(v))
      return fail(out, p, 'expected map')
    const obj = v as Record<string, Json>
    for (const k of Object.keys(obj)) {
      if (!/^(0|[1-9]\d*)$/.test(k) || !(Number(k) in fields)) fail(out, `${p}/${k}`, 'unknown key')
    }
    for (const [k, c] of Object.entries(fields)) {
      if (!(k in obj)) {
        if (!optional.includes(Number(k))) fail(out, `${p}/${k}`, 'missing key')
        continue
      }
      c(obj[k], `${p}/${k}`, out)
    }
  }

const sortedDesc =
  (countIndex: number): Check =>
  (v, p, out) => {
    if (!Array.isArray(v)) return
    for (let i = 1; i < v.length; i++) {
      const a = (v[i - 1] as number[])[countIndex] ?? 0
      const b = (v[i] as number[])[countIndex] ?? 0
      if (b > a) fail(out, `${p}/${i}`, 'not sorted descending')
    }
  }
const all =
  (...cs: Check[]): Check =>
  (v, p, out) => {
    for (const c of cs) c(v, p, out)
  }

// ----------------------------------------------------------------- schema

const stamp = tuple(uint, offset)
const hourWeek = array(uint, 168, 168)
const codeCount = (name: keyof typeof DICT): Check =>
  all(array(tuple(dict(name), uint)), sortedDesc(1))

const meta = map({
  0: text(1, 32),
  1: dict('agent'),
  2: int(0, 4294967295),
  3: uint,
  4: offset,
  5: array(dict('module'), 1, 5),
  6: array(tuple(dict('source'), uint, uint)),
  7: array(uint, 7, 7),
  8: uint,
  9: int(0, 86400),
})

const git = map(
  {
    0: uint,
    1: int(0, 366),
    2: uint,
    3: uint,
    4: hourWeek,
    5: stamp,
    6: nullable(stamp),
    7: all(array(tuple(dict('language'), permille), 0, 12), sortedDesc(1)),
    8: uint,
    9: uint,
    10: permille,
    11: int(-1000, 1000),
    12: uint,
    13: uint,
    15: all(array(tuple(offset, uint), 0, 8), sortedDesc(1)),
    16: map({ 0: uint, 1: uint, 2: uint, 3: permille, 4: uint, 5: uint, 6: uint }),
    17: array(uint, 53, 53),
    18: map({ 0: uint, 1: uint, 2: uint, 3: permille, 4: uint }),
    19: all(array(tuple(int(0, 2 ** 48 - 1), uint, month, uint, uint, uint), 0, 3), sortedDesc(5)),
    20: uint,
    21: array(uint, 48, 48),
    22: array(uint, 12, 12),
    23: array(tuple(uint, uint, dict('language')), 0, 3),
  },
  [22, 23],
)

const agent = map(
  {
    0: all(array(tuple(dict('agent'), uint, uint, uint), 1), sortedDesc(2)),
    1: all(array(tuple(dict('model'), uint), 0, 8), sortedDesc(1)),
    2: uint,
    3: uint,
    4: uint,
    5: uint,
    6: uint,
    7: hourWeek,
    8: stamp,
    9: nullable(stamp),
    10: uint,
    11: uint,
    12: uint,
    13: all(array(tuple(dict('tool'), uint), 0, 12), sortedDesc(1)),
    14: map({
      0: uint,
      1: uint,
      2: permille,
      3: permille,
      4: permille,
      5: permille,
      6: permille,
      7: permille,
    }),
    15: uint,
    16: uint,
    17: uint,
    18: uint,
    19: text(1, 300),
    20: dict('agent'),
    21: stamp,
    22: tuple(uint, uint),
  },
  [19, 20, 21, 22],
)

/** `[typed, intended, count]`: typed must be a vocabulary typo of exactly the intended command. */
const typoCount: Check = (v, p, out) => {
  tuple(text(1, 24), dict('command'), uint)(v, p, out)
  if (!Array.isArray(v) || typeof v[0] !== 'string') return
  const from = TYPO_VOCABULARY.get(v[0])
  if (from === undefined) fail(out, `${p}/0`, 'typo text is not in the dictionary typo vocabulary')
  else if (from !== v[1]) fail(out, `${p}/1`, `typo intends command ${from}, not ${String(v[1])}`)
}
const shell = map({
  0: uint,
  1: all(array(tuple(dict('command'), uint), 0, 20), sortedDesc(1)),
  2: all(array(typoCount, 0, 10), sortedDesc(2)),
  3: uint,
  4: array(dict('shell'), 1, 3),
  5: bool,
  6: bool,
  7: uint,
})

const semantic = map(
  {
    0: codeCount('anger'),
    1: array(uint, 24, 24),
    2: array(tuple(dict('anger'), array(uint, 6, 6))),
    3: codeCount('collab'),
    4: codeCount('question'),
    5: array(text(1, 200), 0, 3),
    6: tuple(permille, permille),
    7: tuple(uint, uint, uint),
    8: int(800, 1000),
    9: tuple(dict('anger'), text(1, 300)),
    10: array(tuple(dict('collab'), stamp, uint, uint, uint), 0, 7),
  },
  [9, 10],
)

const leaks = map({
  0: array(tuple(dict('leakType'), dict('leakSource'), month, dict('leakLevel'), uint), 0, 64),
  1: bool,
  2: uint,
})

const payloadShape = map(
  { 0: meta, 1: git, 2: agent, 3: shell, 4: semantic, 5: leaks },
  [1, 2, 3, 4, 5],
)

// ----------------------------------------------------------------- cross-field rules

const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0)
const graphemes = (s: string): number =>
  [...new Intl.Segmenter('zh-Hant', { granularity: 'grapheme' }).segment(s)].length

/** A quoted message: <= 60 graphemes and nothing that looks like a URL or an email. */
function quoteRule(v: string, path: string, out: Issue[]): void {
  if (graphemes(v) > 60) fail(out, path, 'quote longer than 60 graphemes')
  if (/https?:|www\.|[\w.+-]@[\w-]+\./.test(v)) fail(out, path, 'quote contains a URL or email')
}

function crossField(p: Record<string, Record<string, Json>>, out: Issue[]): void {
  const metaObj = p['0'] ?? {}
  const modules = (metaObj['5'] as number[] | undefined) ?? []
  const present = ['1', '2', '3', '4', '5'].filter((k) => k in p).map(Number)
  if (JSON.stringify([...modules].sort((a, b) => a - b)) !== JSON.stringify(modules))
    fail(out, '/0/5', 'modules must be ascending')
  if (JSON.stringify(modules) !== JSON.stringify(present))
    fail(
      out,
      '/0/5',
      `modules ${JSON.stringify(modules)} != present module keys ${JSON.stringify(present)}`,
    )

  for (const [i, r] of ((metaObj['6'] as number[][] | undefined) ?? []).entries()) {
    if ((r[1] ?? 0) > (r[2] ?? 0)) fail(out, `/0/6/${i}`, 'range first > last')
  }

  const g = p['1']
  if (g) {
    const commits = g['0'] as number
    if (sum(g['4'] as number[]) !== commits) fail(out, '/1/4', 'hourWeek must sum to commits')
    if (sum(g['17'] as number[]) !== commits) fail(out, '/1/17', 'weekly must sum to commits')
    const hw = g['4'] as number[]
    const half = g['21'] as number[]
    for (let h = 0; h < 24; h++) {
      let hour = 0
      for (let wd = 0; wd < 7; wd++) hour += hw[wd * 24 + h] ?? 0
      if ((half[2 * h] ?? 0) + (half[2 * h + 1] ?? 0) !== hour)
        fail(
          out,
          `/1/21/${2 * h}`,
          `half hours ${2 * h},${2 * h + 1} must sum to hour ${h} of hourWeek`,
        )
    }
    const sessions = g['16'] as Record<string, number>
    if ((sessions['5'] ?? 0) > (sessions['0'] ?? 0)) fail(out, '/1/16/5', 'crossDayBursts > bursts')
    if ((sessions['6'] ?? 0) > (sessions['2'] ?? 0))
      fail(out, '/1/16/6', 'longestDaytimeMinutes > longestMinutes')
    const yearEnd = Date.UTC(2026, 11, 31) / 86400000
    for (const [i, r] of (g['19'] as number[][]).entries()) {
      const [, first = 0, , streak = 0, start = 0, repoCommits = 0] = r
      if (streak < 1 || streak > repoCommits)
        fail(out, `/1/19/${i}/3`, 'longest streak must be 1..commits')
      if (start < first) fail(out, `/1/19/${i}/4`, 'streak starts before the repo first day')
      if (start + streak - 1 > yearEnd) fail(out, `/1/19/${i}/4`, 'streak ends after the year')
    }
    const tz = (g['15'] as number[][]).length
    if (tz <= 1 && (g['20'] as number) > 0) fail(out, '/1/20', 'tzChanges > 0 with a single offset')
    if (sum((g['7'] as number[][]).map((x) => x[1] ?? 0)) > 1000)
      fail(out, '/1/7', 'language shares exceed 1000')
    if (commits >= 42 !== (g['6'] !== null))
      fail(out, '/1/6', 'commit42 must be null iff commits < 42')
    if ((g['1'] as number) > commits) fail(out, '/1/1', 'activeDays > commits')
    const months = g['22'] as number[] | undefined
    if (months && sum(months) !== (g['2'] as number) + (g['3'] as number))
      fail(out, '/1/22', 'monthLines must sum to linesAdded + linesDeleted')
    const stats = g['23'] as number[][] | undefined
    if (stats) {
      const top = g['19'] as number[][]
      if (stats.length !== top.length) fail(out, '/1/23', 'topRepoStats must match topRepos')
      for (const [i, r] of stats.entries()) {
        const days = r[1] ?? 0
        if (days < 1 || days > (top[i]?.[5] ?? 0))
          fail(out, `/1/23/${i}/1`, 'repo active days must be 1..commits')
      }
    }
  }

  const a = p['2']
  if (a) {
    const messages = a['3'] as number
    if (sum(a['7'] as number[]) !== messages) fail(out, '/2/7', 'hourWeek must sum to messages')
    if (messages >= 42 !== (a['9'] !== null))
      fail(out, '/2/9', 'message42 must be null iff messages < 42')
    const usage = a['0'] as number[][]
    if (sum(usage.map((u) => u[3] ?? 0)) !== a['6'])
      fail(out, '/2/6', 'replies must equal sum of usage replies')
    if (sum(usage.map((u) => u[1] ?? 0)) !== a['2'])
      fail(out, '/2/2', 'sessions must equal sum of usage sessions')
    if ((a['18'] as number) > messages) fail(out, '/2/18', 'transcriptMessages > messages')
    if ((a['5'] as number) > (a['18'] as number))
      fail(out, '/2/5', 'questions > transcriptMessages')
    if (typeof a['19'] === 'string') quoteRule(a['19'], '/2/19', out)
    const firstAgent = a['20']
    if (firstAgent !== undefined && !usage.some((u) => u[0] === firstAgent))
      fail(out, '/2/20', 'firstAgent must be one of the agents in usage')
    if (a['21'] !== undefined && (a['12'] as number) === 0)
      fail(out, '/2/21', 'loopAt present but longestLoop is 0')
    const warmth = a['22'] as number[] | undefined
    if (warmth && Math.max(...warmth) > (a['18'] as number))
      fail(out, '/2/22', 'warmth counts exceed transcriptMessages')
  }

  const x = p['4']
  if (x) {
    if (!a) fail(out, '/4', 'semantic requires the agent module')
    const samples = x['7'] as number[]
    if (sum((x['0'] as number[][]).map((c) => c[1] ?? 0)) !== samples[0])
      fail(out, '/4/0', 'anger counts must sum to sample size')
    if (sum((x['3'] as number[][]).map((c) => c[1] ?? 0)) !== samples[1])
      fail(out, '/4/3', 'collab counts must sum to sample size')
    if (sum((x['4'] as number[][]).map((c) => c[1] ?? 0)) !== samples[2])
      fail(out, '/4/4', 'question counts must sum to sample size')
    const angry = sum((x['0'] as number[][]).filter((c) => c[0] !== 0).map((c) => c[1] ?? 0))
    if (sum(x['1'] as number[]) !== angry)
      fail(out, '/4/1', 'angerHours must sum to non-OTHER anger count')
    for (const [i, row] of (x['2'] as [number, number[]][]).entries()) {
      const n = (x['0'] as number[][]).find((c) => c[0] === row[0])?.[1] ?? 0
      if (sum(row[1]) !== n) fail(out, `/4/2/${i}`, 'cross buckets must sum to the reason count')
    }
    for (const [i, v] of (x['5'] as string[]).entries()) {
      if (graphemes(v) > 40) fail(out, `/4/5/${i}`, 'verdict longer than 40 graphemes')
      if (/https?:|www\.|@|[/\\]\w/.test(v))
        fail(out, `/4/5/${i}`, 'verdict contains a URL, email or path')
    }
    if (metaObj['1'] === 0) fail(out, '/0/1', 'semantic present but meta.agent is none')
    const quote = x['9'] as [number, string] | undefined
    if (quote) {
      quoteRule(quote[1], '/4/9/1', out)
      if (quote[0] === 0 || !(x['0'] as number[][]).some((c) => c[0] === quote[0]))
        fail(out, '/4/9/0', 'angerQuote reason must be a labelled non-OTHER reason')
    }
    for (const [i, e] of ((x['10'] as number[][] | undefined) ?? []).entries()) {
      if (!(x['3'] as number[][]).some((c) => c[0] === e[0]))
        fail(out, `/4/10/${i}/0`, 'collabExamples style must be a labelled style')
    }
  }

  const l = p['5']
  if (l && sum((l['0'] as number[][]).map((i) => i[4] ?? 0)) !== l['2'])
    fail(out, '/5/2', 'total must equal sum of item counts')
}

/** Validate a decoded v1 payload. Returns an empty list when valid. */
export function validatePayloadV1(value: unknown): Issue[] {
  const out: Issue[] = []
  payloadShape(value, '', out)
  if (out.length === 0) crossField(value as Record<string, Record<string, Json>>, out)
  return out
}
