import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { duration, ease, spring, stagger } from './motion'
import { renderMotionCss } from './motion-css'

const cssPath = join(import.meta.dirname, 'motion.css')

describe('motion tokens', () => {
  it('motion.css is generated from motion.ts', () => {
    const expected = renderMotionCss()
    if (process.env.UPDATE_MOTION_CSS) writeFileSync(cssPath, expected)
    expect(readFileSync(cssPath, 'utf8')).toBe(expected)
  })

  it('exits are faster than enters (PLAN-impl §2.3)', () => {
    expect(duration.exit).toBeGreaterThanOrEqual(200)
    expect(duration.exit).toBeLessThanOrEqual(250)
    expect(duration.exit).toBeLessThan(duration.enter)
  })

  it('count-up stays within 0.8–1.5s', () => {
    expect(duration.count).toBeGreaterThanOrEqual(duration.countMin)
    expect(duration.count).toBeLessThanOrEqual(duration.countMax)
    expect(duration.countMin).toBe(800)
    expect(duration.countMax).toBe(1500)
  })

  it('stagger stays within 40–60ms', () => {
    for (const ms of Object.values(stagger)) {
      expect(ms).toBeGreaterThanOrEqual(40)
      expect(ms).toBeLessThanOrEqual(60)
    }
  })

  it('only the celebrate spring overshoots', () => {
    expect(spring.calm.bounce).toBe(0)
    expect(spring.snappy.bounce).toBe(0)
    expect(spring.celebrate.bounce).toBeGreaterThan(0)
  })

  it('easing curves are valid cubic-beziers', () => {
    for (const [x1, , x2] of Object.values(ease)) {
      expect(x1).toBeGreaterThanOrEqual(0)
      expect(x1).toBeLessThanOrEqual(1)
      expect(x2).toBeGreaterThanOrEqual(0)
      expect(x2).toBeLessThanOrEqual(1)
    }
  })
})
