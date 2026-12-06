import { describe, expect, it } from 'vitest'

import { callToAction } from './cta'

describe('call to action', () => {
  it('CFP through 2027-01-15 23:59 Taipei, tickets after', () => {
    expect(callToAction(Date.parse('2026-12-01T00:00:00Z'))).toBe('cfp')
    expect(callToAction(new Date('2027-01-15T23:59:59+08:00'))).toBe('cfp')
    expect(callToAction(new Date('2027-01-16T00:00:00+08:00'))).toBe('tickets')
    expect(callToAction(Date.parse('2027-01-15T16:00:00Z'))).toBe('tickets')
  })
})
