import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { format, resolveConfig } from 'prettier'
import { describe, expect, it } from 'vitest'

import {
  actCardTimeline,
  countUpDuration,
  cssBezier,
  dampingRatio,
  duration,
  ease,
  exitY,
  offset,
  scale,
  spring,
  springEase,
  springSamples,
  stagger,
  timing,
  universe,
} from './motion'
import { renderMotionCss } from './motion-css'

const cssPath = join(import.meta.dirname, 'motion.css')

describe('motion.css', () => {
  it('is generated from motion.ts', async () => {
    // Formatted like the repo's Prettier run would, so `prettier --write` is a no-op on it.
    const options = await resolveConfig(cssPath)
    const expected = await format(renderMotionCss(), { ...options, filepath: cssPath })
    if (process.env.UPDATE_MOTION_CSS) writeFileSync(cssPath, expected)
    expect(readFileSync(cssPath, 'utf8')).toBe(expected)
  })

  it('uses the grammar CSS names', () => {
    const css = renderMotionCss()
    for (const name of ['enter', 'exit', 'move', 'count', 'press']) {
      expect(css).toContain(`--ease-${name}:`)
    }
    expect(css).toContain('--ease-linear: linear;')
    expect(css).toContain('--duration-press: 120ms;')
    expect(css).toContain('--duration-act-card-long: 3200ms;')
  })
})

// Each expectation below is copied from docs/design/motion-grammar.md.
describe('motion-grammar.md', () => {
  it('§1 durations', () => {
    expect(duration).toEqual({
      press: 120,
      exitFast: 180,
      exit: 220,
      ui: 240,
      crossfade: 300,
      enter: 480,
      enterHero: 720,
      countUpMin: 800,
      countUpMax: 1500,
      scene: 900,
      actScene: 1400,
      morph: 1200,
      actCard: 1600,
      actCardLong: 3200,
      flip: 560,
      holdBeforeAdvance: 400,
    })
  })

  it('§2 easings', () => {
    expect(cssBezier(ease.enter)).toBe('cubic-bezier(0.16, 1, 0.3, 1)')
    expect(cssBezier(ease.exit)).toBe('cubic-bezier(0.55, 0, 1, 0.45)')
    expect(cssBezier(ease.move)).toBe('cubic-bezier(0.65, 0, 0.35, 1)')
    expect(cssBezier(ease.count)).toBe('cubic-bezier(0.22, 1, 0.36, 1)')
    expect(cssBezier(ease.press)).toBe('cubic-bezier(0.3, 0, 0.5, 1)')
    expect(cssBezier(ease.linear)).toBe('linear')
  })

  it('§3 springs and their damping ratios', () => {
    expect(spring.calm).toMatchObject({ stiffness: 260, damping: 32, mass: 1 })
    expect(spring.soft).toMatchObject({ stiffness: 170, damping: 26, mass: 1 })
    expect(spring.gesture).toMatchObject({ stiffness: 500, damping: 45, mass: 1 })
    expect(spring.celebrate).toMatchObject({ stiffness: 320, damping: 22, mass: 1 })
    expect(dampingRatio(spring.calm)).toBeCloseTo(0.99, 2)
    expect(dampingRatio(spring.soft)).toBeCloseTo(1.0, 2)
    expect(dampingRatio(spring.gesture)).toBeCloseTo(1.01, 2)
    expect(dampingRatio(spring.celebrate)).toBeCloseTo(0.61, 2)
  })

  it('§3 only celebrate overshoots (≈9%)', () => {
    for (const token of [spring.calm, spring.soft, spring.gesture]) {
      expect(Math.max(...springSamples(token))).toBeLessThan(1.005)
    }
    const peak = Math.max(...springSamples(spring.celebrate))
    expect(peak).toBeGreaterThan(1.07)
    expect(peak).toBeLessThan(1.11)
  })

  it('§3 springEase maps 0 → 0, 1 → 1 and keeps overshoot', () => {
    const calm = springEase(spring.calm)
    const celebrate = springEase(spring.celebrate)
    expect(calm(0)).toBe(0)
    expect(calm(1)).toBe(1)
    expect(calm(0.5)).toBeGreaterThan(0.5)
    expect(Math.max(...Array.from({ length: 101 }, (_, i) => celebrate(i / 100)))).toBeGreaterThan(
      1.05,
    )
  })

  it('§4 count-up duration formula', () => {
    expect(countUpDuration(0)).toBe(800)
    expect(countUpDuration(7)).toBeCloseTo(800 + 175 * Math.log10(7))
    expect(countUpDuration(1000)).toBe(1325)
    expect(countUpDuration(9999)).toBeCloseTo(1500, -1)
    expect(countUpDuration(10_000_000)).toBe(1500)
  })

  it('§5 staggers', () => {
    expect(stagger).toEqual({
      line: 50,
      grapheme: 18,
      graphemeLineMax: 600,
      item: 60,
      card: 1200,
      beatMin: 3000,
      beatMax: 4000,
    })
  })

  it('§6 offsets and scales', () => {
    expect(offset.enterY).toBe(24)
    expect(exitY(1)).toBe(-12)
    expect(exitY(-1)).toBe(12)
    expect(scale).toMatchObject({ heroFrom: 0.96, press: 0.97, celebrateFrom: 0.6 })
  })

  it('§7 old exit and new enter overlap by 100ms', () => {
    expect(timing.firstEnter).toBe(120)
    expect(duration.exit - timing.firstEnter).toBe(timing.overlap)
    expect(timing.overlap).toBe(100)
  })

  it('§8 act card timelines add up', () => {
    const { standard, long } = actCardTimeline
    expect(standard).toMatchObject({
      keyword: [0, 400],
      title: [120, 520],
      hold: [400, 1380],
      exit: [1380, 1600],
    })
    for (const card of [standard, long]) {
      expect(card.exit[1]).toBe(card.total)
      expect(card.exit[1] - card.exit[0]).toBe(duration.exit)
      expect(card.hold[1]).toBe(card.exit[0])
    }
    expect(long.total).toBe(3200)
  })

  it('§9 universe tweens', () => {
    expect(universe.story).toEqual({ duration: 900, ease: ease.move })
    expect(universe.act).toEqual({ duration: 1400, ease: ease.move })
    expect(universe.flowPage).toEqual({ duration: 900, ease: ease.move })
    expect(universe.morph).toEqual({ duration: 1200, ease: ease.move })
    expect(universe.reduced).toEqual({ duration: 300, ease: ease.linear })
  })

  it('§0 enters are 480–720ms, exits 180–220ms', () => {
    for (const ms of [duration.enter, duration.enterHero]) {
      expect(ms).toBeGreaterThanOrEqual(480)
      expect(ms).toBeLessThanOrEqual(720)
    }
    for (const ms of [duration.exitFast, duration.exit]) {
      expect(ms).toBeGreaterThanOrEqual(180)
      expect(ms).toBeLessThanOrEqual(220)
    }
  })
})
