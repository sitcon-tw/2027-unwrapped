// One payload validator: fixtures/validate.ts re-exports the codec's schema step, so the
// "parity" between the A0 reference and the codec now holds by construction.

import { validatePayloadV1 } from '@unwrapped/codec'
import { describe, expect, it } from 'vitest'

import { validatePayloadJson } from '../fixtures/validate'
import { load, ROLES } from './__tests__/load'

describe('validator', () => {
  it('is the codec validator', () => {
    expect(validatePayloadJson).toBe(validatePayloadV1)
  })
  it('accepts every fixture payload', () => {
    for (const r of ROLES) {
      const p = load(r).payload
      if (p) expect(validatePayloadJson(p)).toEqual([])
    }
  })
})
