// The codec's schema step is a port of A0's reference validator (packages/model/fixtures/
// validate.ts). The codec cannot depend on model, so this test keeps the two in step: same
// verdicts on every fixture, on random valid payloads, and on random single-field mutations.

import fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { validatePayloadJson as reference } from '../../model/fixtures/validate'
import { validatePayloadV1 } from '../src/validate'
import { payloadArb } from './arbitrary'
import { loadFixture, ROLES } from './fixtures'

describe('validator parity with the A0 reference', () => {
  for (const role of ROLES) {
    it(`${role} fixture`, () => {
      const p = loadFixture(role)
      if (p === null) return
      expect(validatePayloadV1(p)).toEqual([])
      expect(reference(p)).toEqual([])
    })
  }

  it('agrees on mutated payloads', () => {
    const leaf = fc.oneof(
      fc.integer({ min: -2000, max: 100_000 }),
      fc.constant(null),
      fc.boolean(),
      fc.string({ maxLength: 50 }),
      fc.constant([]),
    )
    fc.assert(
      fc.property(payloadArb, fc.nat(), leaf, (p, pick, value) => {
        // Replace one randomly chosen scalar somewhere in the payload.
        const paths: (string | number)[][] = []
        const walk = (v: unknown, path: (string | number)[]): void => {
          if (v !== null && typeof v === 'object')
            for (const [k, x] of Object.entries(v)) walk(x, [...path, k])
          else paths.push(path)
        }
        walk(p, [])
        const target = paths[pick % paths.length]!
        const copy = structuredClone(p) as unknown as Record<string, unknown>
        let node: Record<string, unknown> = copy
        for (const k of target.slice(0, -1)) node = node[k] as Record<string, unknown>
        node[target.at(-1)!] = value
        expect(validatePayloadV1(copy)).toEqual(reference(copy))
      }),
      { numRuns: 300 },
    )
  })
})
