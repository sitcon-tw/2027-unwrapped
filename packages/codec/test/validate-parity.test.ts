// There is one payload validator in the repo: the codec's schema step. The model's fixture
// validator re-exports it, so this test only guards that the re-export stays the same function
// and that every A0 fixture passes it.

import { describe, expect, it } from 'vitest'

import { validatePayloadJson as modelExport } from '../../model/fixtures/validate'
import { validatePayloadV1 } from '../src/validate'
import { loadFixture, ROLES } from './fixtures'

describe('single payload validator', () => {
  it('model re-exports the codec validator', () => {
    expect(modelExport).toBe(validatePayloadV1)
  })

  for (const role of ROLES) {
    it(`${role} fixture is valid`, () => {
      const p = loadFixture(role)
      if (p === null) return
      expect(validatePayloadV1(p)).toEqual([])
    })
  }
})
