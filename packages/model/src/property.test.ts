// Property tests: any payload the v1 schema accepts builds without throwing, and every ratio
// the ViewModel exposes stays within 0..1000 permille.

import fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { payloadArb } from '../../codec/test/arbitrary'
import { validatePayloadJson } from '../fixtures/validate'
import { load } from './__tests__/load'
import { buildViewModel } from './build'
import { available } from './availability'
import { STORY_IDS, type ViewModel } from './types'

/** Keys holding permille values anywhere in the ViewModel. */
const RATIO_KEYS = new Set(['share', 'permille', 'similarity', 'strength', 'lateNight'])

function ratios(v: unknown, path = ''): [string, number][] {
  if (Array.isArray(v)) return v.flatMap((x, i) => ratios(x, `${path}/${i}`))
  if (v && typeof v === 'object')
    return Object.entries(v).flatMap(([k, x]) =>
      typeof x === 'number' && RATIO_KEYS.has(k)
        ? [[`${path}/${k}`, x] as [string, number]]
        : ratios(x, `${path}/${k}`),
    )
  return []
}

const gh = load('full').github
const quiz = load('full').quiz
const githubArb = fc.option(
  fc
    .record({
      mergedExternalPullRequests: fc.nat(50),
      pullRequests: fc.nat(50),
      firstRepoYear: fc.option(fc.integer({ min: 2000, max: 2030 })),
    })
    .map((g) => ({
      ...gh!,
      ...g,
      mergedExternalPullRequests: Math.min(g.mergedExternalPullRequests, g.pullRequests),
    })),
)

const check = (vm: ViewModel): void => {
  for (const [path, x] of ratios(vm)) {
    expect(Number.isFinite(x), path).toBe(true)
    expect(x, path).toBeGreaterThanOrEqual(0)
    expect(x, path).toBeLessThanOrEqual(1000)
  }
  for (const id of STORY_IDS) available(vm, id)
  expect(JSON.parse(JSON.stringify(vm))).toEqual(vm) // JSON-safe: no NaN/undefined leaks
}

describe('buildViewModel properties', () => {
  it('generated payloads are schema-valid (sanity of the arbitrary)', () => {
    fc.assert(
      fc.property(payloadArb, (p) => {
        expect(validatePayloadJson(p)).toEqual([])
      }),
      { numRuns: 50 },
    )
  })
  it('never throws and keeps ratios in 0..1000', () => {
    fc.assert(
      fc.property(
        payloadArb,
        githubArb,
        fc.option(fc.constant(quiz)),
        fc.integer(),
        (p, g, q, now) => {
          check(buildViewModel(p, g, q, { now, selections: { verdictIndex: 7, selfMbti: 'INFP' } }))
        },
      ),
      { numRuns: 400 },
    )
  })
  it('no payload never throws', () => {
    fc.assert(
      fc.property(githubArb, fc.option(fc.constant(quiz)), (g, q) => {
        check(buildViewModel(null, g, q))
      }),
      {
        numRuns: 50,
      },
    )
  })
})
