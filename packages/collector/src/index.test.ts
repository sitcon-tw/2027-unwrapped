import { describe, expect, it } from 'vitest'

import { parseArgs } from './index'

describe('parseArgs', () => {
  it('maps flags to actions', () => {
    expect(parseArgs(['--help'])).toBe('help')
    expect(parseArgs(['-v'])).toBe('version')
    expect(parseArgs([])).toBe('collect')
  })
})
