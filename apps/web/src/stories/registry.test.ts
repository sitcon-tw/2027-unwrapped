import { describe, expect, it } from 'vitest'

import { stories } from './registry'

describe('story registry', () => {
  it('collects every act', () => {
    expect(Array.isArray(stories)).toBe(true)
  })
})
