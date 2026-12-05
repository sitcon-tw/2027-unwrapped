// fast-check arbitrary for any payload the v1 schema accepts, cross-field rules included:
// histograms sum to their totals, arrays are sorted descending, null-iff-under-42, and so on.

import fc from 'fast-check'

import agents from '../dict/agents.json' with { type: 'json' }
import codes from '../dict/codes.json' with { type: 'json' }
import commands from '../dict/commands.json' with { type: 'json' }
import languages from '../dict/languages.json' with { type: 'json' }
import models from '../dict/models.json' with { type: 'json' }
import tools from '../dict/tools.json' with { type: 'json' }
import type { Payload } from '../src/schema'
import { TYPO_VOCABULARY } from '../src/validate'

type Dict = { entries: { id: number }[] }
const ids = (d: Dict): number[] => d.entries.map((e) => e.id)
const code = (s: keyof typeof codes): number[] => ids(codes[s] as Dict)
const from = (xs: number[]): fc.Arbitrary<number> => fc.constantFrom(...xs)

const YEAR_END = Date.UTC(2026, 11, 31) / 86400000
const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0)
const utf8Len = (s: string): number => new TextEncoder().encode(s).length
const graphemes = (s: string): number =>
  [...new Intl.Segmenter('zh-Hant', { granularity: 'grapheme' }).segment(s)].length

/** Counts that exercise every CBOR head width: 1, 2, 3 and 5 bytes. */
const count = fc.oneof(
  { weight: 6, arbitrary: fc.nat(23) },
  { weight: 3, arbitrary: fc.nat(300) },
  { weight: 1, arbitrary: fc.nat(70_000) },
)
const big = fc.oneof(count, fc.nat({ max: Number.MAX_SAFE_INTEGER }))
const permille = fc.nat(1000)
const offset = fc.integer({ min: -720, max: 840 })
const stamp = fc.tuple(fc.nat({ max: 2 ** 33 }), offset)
const text = (maxBytes: number): fc.Arbitrary<string> =>
  fc
    .oneof(
      fc.string({ unit: 'grapheme-ascii', minLength: 1, maxLength: maxBytes }),
      fc.string({ unit: 'grapheme', minLength: 1, maxLength: Math.floor(maxBytes / 4) }),
    )
    .filter((s) => utf8Len(s) >= 1 && utf8Len(s) <= maxBytes)

/** Split `total` into `n` non-negative parts using random cut points. */
const split = (total: number, n: number): fc.Arbitrary<number[]> =>
  fc.array(fc.nat(), { minLength: n - 1, maxLength: n - 1 }).map((raw) => {
    const cuts = raw.map((r) => r % (total + 1)).sort((a, b) => a - b)
    return [...cuts, total].map((c, i) => c - (i === 0 ? 0 : (cuts[i - 1] as number)))
  })

const desc = <T extends readonly number[]>(rows: T[], at: number): T[] =>
  [...rows].sort((a, b) => (b[at] as number) - (a[at] as number))

const hourWeek = fc.array(count, { minLength: 168, maxLength: 168 })

const git = hourWeek.chain((hw) => {
  const commits = sum(hw)
  const hours = Array.from({ length: 24 }, (_, h) =>
    sum([0, 1, 2, 3, 4, 5, 6].map((wd) => hw[wd * 24 + h] as number)),
  )
  const halfHours = fc.array(fc.nat(), { minLength: 24, maxLength: 24 }).map((rs) =>
    hours.flatMap((t, h) => {
      const a = (rs[h] as number) % (t + 1)
      return [a, t - a]
    }),
  )
  const tzOffsets = fc.array(fc.tuple(offset, count), { maxLength: 8 }).map((r) => desc(r, 1))
  const repo = fc
    .record({
      hash: fc.nat({ max: 2 ** 48 - 1 }),
      commits: fc.integer({ min: 1, max: 5000 }),
      month: fc.integer({ min: 1, max: 12 }),
      a: fc.nat(),
      b: fc.nat(),
      c: fc.nat(),
    })
    .map(({ hash, commits: n, month, a, b, c }) => {
      const streak = 1 + (a % Math.min(n, 365))
      const first = b % (YEAR_END - streak + 2)
      const start = first + (c % (YEAR_END - streak + 2 - first))
      return [hash, first, month, streak, start, n] as const
    })
  return fc
    .record({
      0: fc.constant(commits),
      1: fc.nat(Math.min(366, commits)),
      2: big,
      3: big,
      4: fc.constant(hw),
      5: stamp,
      6: commits >= 42 ? stamp : fc.constant(null),
      7: fc
        .array(fc.tuple(from(ids(languages)), fc.nat(83)), { maxLength: 12 })
        .map((r) => desc(r, 1)),
      8: count,
      9: count,
      10: permille,
      11: fc.integer({ min: -1000, max: 1000 }),
      12: count,
      13: count,
      15: tzOffsets,
      16: fc
        .record({ b: count, cd: fc.nat(), l: count, d: fc.nat(), w: permille, n: count })
        .map(({ b, cd, l, d, w, n }) => ({
          0: b,
          1: cd % 9,
          2: l,
          3: w,
          4: n,
          5: cd % (b + 1),
          6: d % (l + 1),
        })),
      17: split(commits, 53),
      18: fc.record({ 0: count, 1: count, 2: count, 3: permille, 4: count }),
      19: fc.array(repo, { maxLength: 3 }).map((r) => desc(r, 5)),
      20: count,
      21: halfHours,
    })
    .chain((g) => (g[15].length <= 1 ? fc.constant({ ...g, 20: 0 }) : fc.constant(g)))
})

const agentModule = hourWeek.chain((hw) => {
  const messages = sum(hw)
  return fc
    .record({
      usage: fc.array(fc.tuple(from(ids(agents)), count, count, count), {
        minLength: 1,
        maxLength: 4,
      }),
      transcript: fc.nat(messages),
      q: fc.nat(),
    })
    .chain(({ usage, transcript, q }) =>
      fc.record({
        0: fc.constant(desc(usage, 2)),
        1: fc.array(fc.tuple(from(ids(models)), count), { maxLength: 8 }).map((r) => desc(r, 1)),
        2: fc.constant(sum(usage.map((u) => u[1]))),
        3: fc.constant(messages),
        4: big,
        5: fc.constant(q % (transcript + 1)),
        6: fc.constant(sum(usage.map((u) => u[3]))),
        7: fc.constant(hw),
        8: stamp,
        9: messages >= 42 ? stamp : fc.constant(null),
        10: count,
        11: count,
        12: count,
        13: fc.array(fc.tuple(from(ids(tools)), count), { maxLength: 12 }).map((r) => desc(r, 1)),
        14: fc.record({
          0: count,
          1: count,
          2: permille,
          3: permille,
          4: permille,
          5: permille,
          6: permille,
          7: permille,
        }),
        15: count,
        16: count,
        17: count,
        18: fc.constant(transcript),
      }),
    )
})

const commandRef = from(ids(commands))
const typo = fc.constantFrom(...TYPO_VOCABULARY.entries())
const shell = fc.record({
  0: big,
  1: fc
    .array(fc.tuple(commandRef, count), { maxLength: 20 })
    .map((r) => [...r].sort((a, b) => b[1] - a[1])),
  2: fc
    .array(fc.tuple(typo, count), { maxLength: 10 })
    .map((r) => r.map(([[typed, intended], n]) => [typed, intended, n] as const))
    .map((r) => [...r].sort((a, b) => b[2] - a[2])),
  3: count,
  4: fc.array(from(code('shell')), { minLength: 1, maxLength: 3 }),
  5: fc.boolean(),
  6: fc.boolean(),
  7: count,
})

const codeCounts = (section: keyof typeof codes): fc.Arbitrary<(readonly [number, number])[]> =>
  fc
    .uniqueArray(fc.tuple(from(code(section)), count), { selector: (t) => t[0], maxLength: 8 })
    .map((r) => desc(r, 1))

const verdict = fc
  .string({ unit: 'grapheme', minLength: 1, maxLength: 40 })
  .filter((s) => utf8Len(s) <= 200)
  .filter((s) => graphemes(s) <= 40 && !/https?:|www\.|@|[/\\]\w/.test(s))

const semantic = fc
  .record({
    anger: codeCounts('anger'),
    collab: codeCounts('collab'),
    questions: codeCounts('question'),
  })
  .chain(({ anger, collab, questions }) => {
    const angry = sum(anger.filter((c) => c[0] !== 0).map((c) => c[1]))
    const cross = fc
      .subarray(anger)
      .chain((rows) =>
        fc.tuple(...rows.map(([reason, n]) => split(n, 6).map((b) => [reason, b] as const))),
      )
    return fc.record({
      0: fc.constant(anger),
      1: split(angry, 24),
      2: cross,
      3: fc.constant(collab),
      4: fc.constant(questions),
      5: fc.array(verdict, { maxLength: 3 }),
      6: fc.tuple(permille, permille),
      7: fc.constant([
        sum(anger.map((c) => c[1])),
        sum(collab.map((c) => c[1])),
        sum(questions.map((c) => c[1])),
      ]),
      8: fc.integer({ min: 800, max: 1000 }),
    })
  })

const leaks = fc
  .array(
    fc.tuple(
      from(code('leakType')),
      from(code('leakSource')),
      fc.integer({ min: 1, max: 12 }),
      from(code('leakLevel')),
      count,
    ),
    { maxLength: 64 },
  )
  .chain((items) =>
    fc.record({
      0: fc.constant(items),
      1: fc.boolean(),
      2: fc.constant(sum(items.map((i) => i[4]))),
    }),
  )

const ranges = fc.array(
  fc
    .tuple(from(code('source')), fc.nat(YEAR_END), fc.nat(400))
    .map(([s, a, len]) => [s, a, a + len] as const),
  { maxLength: 8 },
)

const SHELL_MIN = { 0: 0, 1: [], 2: [], 3: 0, 4: [1], 5: false, 6: false, 7: 0 }

/** Any payload the v1 schema accepts. */
export const payloadArb: fc.Arbitrary<Payload> = fc
  .record(
    {
      git: fc.option(git, { nil: undefined }),
      agent: fc.option(agentModule, { nil: undefined }),
      shell: fc.option(shell, { nil: undefined }),
      semantic: fc.option(semantic, { nil: undefined }),
      leaks: fc.option(leaks, { nil: undefined }),
      collector: text(32),
      agentId: from(ids(agents)),
      nonce: fc.nat({ max: 4294967295 }),
      generatedAt: big,
      tz: offset,
      ranges,
      dicts: fc.array(count, { minLength: 7, maxLength: 7 }),
      year: count,
      seconds: fc.nat(86400),
    },
    {
      requiredKeys: [
        'collector',
        'agentId',
        'nonce',
        'generatedAt',
        'tz',
        'ranges',
        'dicts',
        'year',
        'seconds',
      ],
    },
  )
  .map((r) => {
    // semantic needs the agent module and a named agent.
    const sem = r.agent ? r.semantic : undefined
    const agentId = sem && r.agentId === 0 ? 1 : r.agentId
    const modules: Record<number, unknown> = {
      1: r.git,
      2: r.agent,
      3: r.shell,
      4: sem,
      5: r.leaks,
    }
    const present = Object.entries(modules).filter(([, v]) => v !== undefined)
    // At least one module: meta[5] may not be empty.
    if (present.length === 0) present.push(['3', SHELL_MIN])
    return {
      0: {
        0: r.collector,
        1: agentId,
        2: r.nonce,
        3: r.generatedAt,
        4: r.tz,
        5: present.map(([k]) => Number(k)),
        6: r.ranges,
        7: r.dicts,
        8: r.year,
        9: r.seconds,
      },
      ...Object.fromEntries(present),
    } as unknown as Payload
  })
