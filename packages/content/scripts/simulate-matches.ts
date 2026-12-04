// Distribution-risk simulation for the celebrity match (PLAN.md 〈程式人格〉).
//
// Draws N random users whose six trait z-scores are i.i.d. standard normal, z-scores the
// celebrities with the list's own mean and standard deviation, matches each user to the
// celebrity with the highest cosine similarity, and prints how often each celebrity wins
// (top-1) and appears among the three cards (top-3). Exact ties (identical score vectors)
// are broken at random per user, and identical profiles are listed at the end.
//
// Run from the repo root (Node 24 strips the types itself, no dependencies):
//   node packages/content/scripts/simulate-matches.ts [users=10000] [seed=42]

import { readFileSync } from 'node:fs'

const TRAITS = ['night', 'burst', 'volume', 'iterate', 'breadth', 'collab'] as const

interface Celebrity {
  id: string
  name_zh: string
  scores: Record<(typeof TRAITS)[number], number>
}

const users = Number(process.argv[2] ?? 10_000)
const seed = Number(process.argv[3] ?? 42)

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

const mean = TRAITS.map(
  (t) => celebrities.reduce((s, c) => s + c.scores[t], 0) / celebrities.length,
)
const std = TRAITS.map((t, j) =>
  Math.sqrt(
    celebrities.reduce((s, c) => s + (c.scores[t] - mean[j]!) ** 2, 0) / celebrities.length,
  ),
)
const unit = (v: number[]): number[] => {
  const n = Math.hypot(...v)
  return n === 0 ? v : v.map((x) => x / n)
}
const celebVectors = celebrities.map((c) =>
  unit(TRAITS.map((t, j) => (c.scores[t] - mean[j]!) / std[j]!)),
)

const top1 = new Array<number>(celebrities.length).fill(0)
const top3 = new Array<number>(celebrities.length).fill(0)
for (let i = 0; i < users; i++) {
  const u = unit(TRAITS.map(() => gaussian()))
  const ranked = celebVectors
    .map((c, k) => ({ k, sim: c.reduce((s, x, j) => s + x * u[j]!, 0), tie: rand() }))
    .sort((a, b) => b.sim - a.sim || a.tie - b.tie)
  top1[ranked[0]!.k]!++
  for (const { k } of ranked.slice(0, 3)) top3[k]!++
}

const pct = (n: number): string => `${((100 * n) / users).toFixed(1)}%`
const order = celebrities.map((_, k) => k).sort((a, b) => top1[b]! - top1[a]!)

console.log(`users=${users} seed=${seed} celebrities=${celebrities.length}`)
console.log(`trait mean: ${TRAITS.map((t, j) => `${t}=${mean[j]!.toFixed(2)}`).join(' ')}`)
console.log(`trait std:  ${TRAITS.map((t, j) => `${t}=${std[j]!.toFixed(2)}`).join(' ')}`)
console.log(`uniform share would be ${pct(users / celebrities.length)}`)
console.log('')
console.log('| rank | id | name | top-1 share | top-3 share |')
console.log('| ---: | --- | --- | ---: | ---: |')
order.forEach((k, r) => {
  const c = celebrities[k]!
  console.log(`| ${r + 1} | ${c.id} | ${c.name_zh} | ${pct(top1[k]!)} | ${pct(top3[k]!)} |`)
})
const top10 = order.slice(0, 10).reduce((s, k) => s + top1[k]!, 0)
const never = order.filter((k) => top1[k] === 0).map((k) => celebrities[k]!.id)
console.log('')
console.log(`top-10 celebrities take ${pct(top10)} of top-1 matches`)
console.log(`never a top-1 match: ${never.length ? never.join(', ') : 'none'}`)

const groups = new Map<string, string[]>()
for (const c of celebrities) {
  const key = TRAITS.map((t) => c.scores[t]).join(' ')
  groups.set(key, [...(groups.get(key) ?? []), c.id])
}
const dupes = [...groups].filter(([, ids]) => ids.length > 1)
console.log(
  `identical score vectors: ${dupes.length ? dupes.map(([k, ids]) => `[${k}] ${ids.join(' = ')}`).join('; ') : 'none'}`,
)
