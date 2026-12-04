import { describe, expect, it } from 'vitest'

import { SC42_PREFIX } from './index'

describe('codec', () => {
  it('exposes the SC42 prefix', () => {
    expect(SC42_PREFIX).toBe('SC42')
  })
})
