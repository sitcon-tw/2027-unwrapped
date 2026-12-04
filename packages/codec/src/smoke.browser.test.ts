import { describe, expect, it } from 'vitest'

import { SC42_PREFIX } from './index'

// Runs in a real browser (Vitest browser mode + Playwright) to prove the codec
// uses only web-platform APIs available to the site.
describe('codec in the browser', () => {
  it('has web compression streams', () => {
    expect(typeof CompressionStream).toBe('function')
    expect(SC42_PREFIX).toBe('SC42')
  })
})
