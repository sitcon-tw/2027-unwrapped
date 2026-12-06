import celebritiesJson from '@unwrapped/content/data/celebrities.json' with { type: 'json' }
import { describe, expect, it } from 'vitest'

import { load } from './__tests__/load'
import {
  celebrityMatch,
  celebrityStats,
  celebrityZ,
  rankCelebrities,
  reasonsFor,
  userZ,
  zToScore,
} from './celebrity'

import { celebrities, type Celebrity } from './data'
import { CELEBRITY_FEATURES } from './types'
import {
  CELEBRITY_BIAS,
  CELEBRITY_BIAS_BOUND,
  SIMILARITY_ANCHORS,
  USER_FEATURE_STATS,
  similarityPermille,
} from './calibration'

const mk = (id: string, s: Partial<Celebrity['scores']>): Celebrity => ({
  id,
  name: id,
  discipline: 'd',
  era: 'e',
  anecdote: 'a',
  scores: { night: 3, burst: 3, volume: 3, iterate: 3, breadth: 3, collab: 3, ...s },
})

describe('celebrity matching (G2 mean-impute)', () => {
  it('resolves display fields by id from celebrities.json (never country or region)', () => {
    const raw = new Map(celebritiesJson.celebrities.map((c) => [c.id, c]))
    for (const c of celebrities) {
      const r = raw.get(c.id)!
      expect(c).toMatchObject({
        name: r.name_en,
        discipline: r.discipline,
        era: r.era,
        anecdote: r.anecdote,
      })
      expect(c).not.toHaveProperty('country')
      expect(c).not.toHaveProperty('region')
    }
  })
  it('the table has 42 celebrities with six scores each', () => {
    expect(celebrities).toHaveLength(42)
    for (const c of celebrities)
      expect(Object.keys(c.scores).sort()).toEqual([...CELEBRITY_FEATURES].sort())
  })
  it('z-scores celebrities over known scores; null stays null (z = 0 in the cosine)', () => {
    const list = [mk('a', { night: 1 }), mk('b', { night: 5 }), mk('c', { night: null })]
    const stats = celebrityStats(list)
    expect(stats.mean[0]).toBe(3)
    expect(celebrityZ(list[2]!, stats)[0]).toBeNull()
    expect(celebrityZ(list[1]!, stats)[0]).toBeCloseTo(1)
  })
  it('a sparse celebrity is not inflated: null is z = 0 over all six dims', () => {
    // user strongly high on night only; "sparse" knows only night, "dense" also has an opposite trait
    const list = [
      mk('dense', { night: 5, burst: 1 }),
      mk('sparse', {
        night: 5,
        burst: null,
        volume: null,
        iterate: null,
        breadth: null,
        collab: null,
      }),
      mk('x', { night: 1, burst: 5 }),
      mk('y', { night: 2, burst: 4, volume: 1 }),
    ]
    const r = rankCelebrities([2, -2, 0, 0, 0, 0], list)
    const sparse = r.find((x) => x.celebrity.id === 'sparse')!
    // Mean-impute: cosine = z_night alignment only, so < 1 even though night agrees perfectly.
    expect(sparse.cosine).toBeLessThan(1)
    expect(r[0]!.celebrity.id).toBe('dense')
  })
  it('ties break by id ascending', () => {
    const list = [mk('b', { night: 5 }), mk('a', { night: 5 }), mk('c', { night: 1 })]
    expect(rankCelebrities([1, 0, 0, 0, 0, 0], list).map((x) => x.celebrity.id)).toEqual([
      'a',
      'b',
      'c',
    ])
  })
  it('reasons: only known celebrity features with positive contribution, top two', () => {
    const zu = [2, -1, 0.5, 1, -0.2, null]
    const zc = [1, -3, null, -1, -0.1, 3]
    const r = reasonsFor(zu, zc)
    expect(r.map((x) => x.feature)).toEqual(['burst', 'night'])
    expect(r[0]!.direction).toBe('low')
    expect(r.every((x) => x.contribution > 0)).toBe(true)
    expect(reasonsFor([1, 0, 0, 0, 0, 0], [null, 1, 1, 1, 1, 1])).toEqual([])
  })
  it('user z clamps, transforms volume on log scale, scores 1..5', () => {
    const z = userZ({
      night: 99999,
      burst: 300,
      // The reference median: z = 0 by construction, whatever the calibrated μ.
      volume: 10 ** USER_FEATURE_STATS.volume.mu - 1,
      iterate: 0.12,
      breadth: 1500,
      collab: null,
    })
    expect(z.night).toBe(3)
    expect(z.volume).toBeCloseTo(0, 1)
    expect(z.collab).toBeNull()
    expect([
      zToScore(-2),
      zToScore(-0.5),
      zToScore(0),
      zToScore(0.5),
      zToScore(2),
      zToScore(null),
    ]).toEqual([1, 2, 3, 4, 5, null])
  })
  it('similarity mapping is monotone, bounded and passes through its anchors', () => {
    expect(similarityPermille(-1)).toBe(0)
    expect(similarityPermille(1)).toBe(1000)
    expect(similarityPermille(5)).toBe(1000) // a biased score above 1 is clamped
    expect(similarityPermille(Number.NaN)).toBe(0)
    for (const [score, permille] of SIMILARITY_ANCHORS)
      expect(similarityPermille(score)).toBe(permille)
    let prev = -1
    for (let s = -1; s <= 1.0001; s += 0.01) {
      const v = similarityPermille(s)
      expect(v).toBeGreaterThanOrEqual(prev)
      prev = v
    }
  })
})

describe('hubness bias and similarity display (G3)', () => {
  it('every bias is a known celebrity within the bound', () => {
    const ids = new Set(celebrities.map((c) => c.id))
    for (const [id, b] of Object.entries(CELEBRITY_BIAS)) {
      expect(ids.has(id)).toBe(true)
      expect(Math.abs(b)).toBeLessThanOrEqual(CELEBRITY_BIAS_BOUND)
    }
  })

  it('ranks by cosine + bias, and the displayed similarity never rises down the list', () => {
    // A spread of user vectors, including the extremes of every axis.
    const users: number[][] = []
    for (let j = 0; j < 6; j++)
      for (const v of [-3, -1, 1, 3])
        users.push(CELEBRITY_FEATURES.map((_, k) => (k === j ? v : 0.3)))
    for (const zu of users) {
      const r = rankCelebrities(zu)
      for (let i = 1; i < r.length; i++) {
        expect(r[i]!.score).toBeLessThanOrEqual(r[i - 1]!.score)
        expect(r[i]!.score).toBeCloseTo(r[i]!.cosine + (CELEBRITY_BIAS[r[i]!.celebrity.id] ?? 0))
        expect(similarityPermille(r[i]!.score)).toBeLessThanOrEqual(
          similarityPermille(r[i - 1]!.score),
        )
      }
    }
  })

  it('the full fixture still gets a plausible top match', () => {
    const f = load('full')
    const m = celebrityMatch(f.payload!, f.github)
    if (!m.ok) throw new Error(m.reason)
    const [top, second, third] = m.value.matches
    // Shared traits to show, and displayed in rank order.
    expect(top!.reasons.length).toBeGreaterThan(0)
    expect(top!.similarity).toBeGreaterThanOrEqual(second!.similarity)
    expect(second!.similarity).toBeGreaterThanOrEqual(third!.similarity)
    // The bias can only reorder close calls: the top match's raw cosine is clearly positive and
    // within the bias spread (2 × bound) of the best raw cosine.
    const z = userZ(m.value.raw)
    const ranked = rankCelebrities(CELEBRITY_FEATURES.map((ft) => z[ft]))
    expect(ranked[0]!.celebrity.id).toBe(top!.celebrityId)
    const best = Math.max(...ranked.map((x) => x.cosine))
    expect(ranked[0]!.cosine).toBeGreaterThan(0.3)
    expect(best - ranked[0]!.cosine).toBeLessThanOrEqual(2 * CELEBRITY_BIAS_BOUND)
  })
})
