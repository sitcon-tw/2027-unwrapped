import celebritiesJson from '@unwrapped/content/data/celebrities.json' with { type: 'json' }
import { describe, expect, it } from 'vitest'

import {
  celebrityStats,
  celebrityZ,
  rankCelebrities,
  reasonsFor,
  userZ,
  zToScore,
} from './celebrity'

import { celebrities, type Celebrity } from './data'
import { CELEBRITY_FEATURES } from './types'
import { similarityPermille } from './calibration'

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
        name: r.name_zh,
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
      volume: 199,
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
  it('similarity mapping is monotone and bounded', () => {
    expect(similarityPermille(-1)).toBe(0)
    expect(similarityPermille(0)).toBe(500)
    expect(similarityPermille(1)).toBe(1000)
    expect(similarityPermille(Number.NaN)).toBe(0)
  })
})
