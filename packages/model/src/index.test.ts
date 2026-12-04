import { describe, expect, it } from 'vitest'

import { UNWRAPPED_YEAR } from './index'

describe('model', () => {
  it('targets 2026', () => {
    expect(UNWRAPPED_YEAR).toBe(2026)
  })
})
