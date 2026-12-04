// Distribution-risk simulation for the celebrity match (PLAN.md 〈程式人格〉).
//
// Draws N random users whose six trait z-scores are i.i.d. standard normal, z-scores the
// celebrities with the list's own per-trait mean and standard deviation (over known scores
// only), and ranks celebrities by the null-aware cosine similarity:
//
//   sim(u, c) = Σ_{j∈K} z_u,j · z_c,j / (‖z_u,K‖ · ‖z_c,K‖),   K = traits where c's score is not null
//
// Exact ties are broken by celebrity id in ascending order, the same deterministic rule the
// app must use. Prints how often each celebrity wins (top-1) and appears among the three
// cards (top-3), flags anyone above the hot-match threshold, and lists identical profiles.
//
// A third argument `mean-impute` runs the comparison variant instead: a null counts as the
// population mean (z = 0), so the user's norm uses all six traits. It is not the contract;
// it shows how much of the hot-match risk comes from profiles with few known traits.
//
// Run from the repo root (Node 24 strips the types itself, no dependencies):
//   node packages/content/scripts/simulate-matches.ts [users=10000] [seed=42] [null-aware|mean-impute]

import { readFileSync } from 'node:fs'

const TRAITS = ['night', 'burst', 'volume', 'iterate', 'breadth', 'collab'] as const
const HOT_SHARE = 0.15

interface Celebrity {
  id: string
  name_zh: string
  scores: Record<(typeof TRAITS)[number], number | null>
}

const users = Number(process.argv[2] ?? 10_000)
const seed = Number(process.argv[3] ?? 42)
const mode = process.argv[4] ?? 'null-aware'
if (mode !== 'null-aware' && mode !== 'mean-impute') throw new Error(`unknown mode ${mode}`)

const { celebrities } = JSON.parse(
  readFileSync(new URL('../data/celebrities.json', import.meta.url), 'utf8'),
) as { celebrities: Celebrity[] }

// mulberry32: small seeded PRNG so every run prints the same table.
function mulberry32(a: number): () => number {
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = mulberry32(seed)
const gaussian = (): number => {
  // Box–Muller; 1 - rand() keeps the log argument in (0, 1].
  const u = 1 - rand()
  const v = rand()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

const known = (t: (typeof TRAITS)[number]): number[] =>
  celebrities.flatMap((c) => (c.scores[t] === null ? [] : [c.scores[t]]))
const mean = TRAITS.map((t) => {
  const xs = known(t)
  return xs.reduce((s, x) => s + x, 0) / xs.length
})
const std = TRAITS.map((t, j) => {
  const xs = known(t)
  return Math.sqrt(xs.reduce((s, x) => s + (x - mean[j]!) ** 2, 0) / xs.length)
})

// z-score per celebrity; null stays null so the cosine can skip it.
const celebZ = celebrities.map((c) =>
  TRAITS.map((t, j) => {
    const x = c.scores[t]
    return x === null ? null : (x - mean[j]!) / std[j]!
  }),
)

function similarity(u: number[], c: (number | null)[]): number {
  let dot = 0
  let uu = 0
  let cc = 0
  c.forEach((z, j) => {
    if (z === null) {
      if (mode === 'mean-impute') uu += u[j]! ** 2
      return
    }
    dot += z * u[j]!
    uu += u[j]! ** 2
    cc += z ** 2
  })
  return uu === 0 || cc === 0 ? 0 : dot / Math.sqrt(uu * cc)
}

const top1 = new Array<number>(celebrities.length).fill(0)
const top3 = new Array<number>(celebrities.length).fill(0)
for (let i = 0; i < users; i++) {
  const u = TRAITS.map(() => gaussian())
  const ranked = celebZ
    .map((c, k) => ({ k, id: celebrities[k]!.id, sim: similarity(u, c) }))
    .sort((a, b) => b.sim - a.sim || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  top1[ranked[0]!.k]!++
  for (const { k } of ranked.slice(0, 3)) top3[k]!++
}

const pct = (n: number): string => `${((100 * n) / users).toFixed(1)}%`
const order = celebrities.map((_, k) => k).sort((a, b) => top1[b]! - top1[a]!)
const dims = (c: Celebrity): number => TRAITS.filter((t) => c.scores[t] !== null).length

console.log(`users=${users} seed=${seed} mode=${mode} celebrities=${celebrities.length}`)
console.log(`trait mean: ${TRAITS.map((t, j) => `${t}=${mean[j]!.toFixed(2)}`).join(' ')}`)
console.log(`trait std:  ${TRAITS.map((t, j) => `${t}=${std[j]!.toFixed(2)}`).join(' ')}`)
console.log(`known scores per trait: ${TRAITS.map((t) => `${t}=${known(t).length}`).join(' ')}`)
console.log(`uniform share would be ${pct(users / celebrities.length)}`)
console.log('')
console.log('| rank | id | name | known traits | top-1 share | top-3 share |')
console.log('| ---: | --- | --- | ---: | ---: | ---: |')
order.forEach((k, r) => {
  const c = celebrities[k]!
  console.log(
    `| ${r + 1} | ${c.id} | ${c.name_zh} | ${dims(c)} | ${pct(top1[k]!)} | ${pct(top3[k]!)} |`,
  )
})
const top10 = order.slice(0, 10).reduce((s, k) => s + top1[k]!, 0)
const never = order.filter((k) => top1[k] === 0).map((k) => celebrities[k]!.id)
const hot = order.filter((k) => top1[k]! / users > HOT_SHARE).map((k) => celebrities[k]!.id)
console.log('')
console.log(`top-10 celebrities take ${pct(top10)} of top-1 matches`)
console.log(`above ${HOT_SHARE * 100}% top-1 share: ${hot.length ? hot.join(', ') : 'none'}`)
console.log(`never a top-1 match: ${never.length ? never.join(', ') : 'none'}`)

const groups = new Map<string, string[]>()
for (const c of celebrities) {
  const key = TRAITS.map((t) => c.scores[t] ?? '-').join(' ')
  groups.set(key, [...(groups.get(key) ?? []), c.id])
}
const dupes = [...groups].filter(([, ids]) => ids.length > 1)
console.log(
  `identical score vectors: ${dupes.length ? dupes.map(([k, ids]) => `[${k}] ${ids.join(' = ')}`).join('; ') : 'none'}`,
)
