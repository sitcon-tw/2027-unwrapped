// The A4a tables carry worked examples; the engine must reproduce every one of them.

import { describe, expect, it } from 'vitest'

import { placeRules, relationshipRules } from './data'
import { pick, strength } from './rules'

describe.each([
  ['places.json', placeRules],
  ['relationship.json', relationshipRules],
])('%s examples', (_, table) => {
  for (const type of table.types)
    for (const ex of type.examples ?? [])
      it(`${type.code} ${JSON.stringify(ex.features)} -> ${ex.strength}`, () => {
        expect(Math.abs(strength(type, ex.features) - ex.strength)).toBeLessThanOrEqual(1)
      })
})

describe('pick', () => {
  it('breaks ties by priority and drops weak signals', () => {
    const types = [
      {
        id: 1,
        code: 'A',
        priority: 2,
        evidence: null,
        gates: [],
        scales: [{ feature: 'x', lo: 0, hi: 1, weight: 1 }],
      },
      {
        id: 2,
        code: 'B',
        priority: 1,
        evidence: null,
        gates: [],
        scales: [{ feature: 'x', lo: 0, hi: 1, weight: 1 }],
      },
    ]
    expect(pick(types, { x: 0.5 }, 400)?.type.code).toBe('B')
    expect(pick(types, { x: 0.3 }, 400)).toBeNull()
  })
})
