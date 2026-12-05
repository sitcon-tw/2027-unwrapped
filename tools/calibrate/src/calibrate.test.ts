import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { analyze, allCodes, HOT_SHARE, proposedRules, proposeScale } from './analyze.ts'
import { patchedCalibration, patchedMbti } from './patch.ts'
import { reportMarkdown } from './report.ts'
import type { Sample } from './samples.ts'
import { apportion, median, quantile } from './stats.ts'
import { fixtureStrings, synthesize } from './synth.ts'
import { CALIBRATION_TS, decodeSync, FIXTURE_ROLES, MBTI_JSON, ROOT } from './workspace.ts'

const decodeAll = (set: string, strings: readonly string[]): Sample[] =>
  strings.map((s, i) => {
    const r = decodeSync(s)
    if (!r.ok) throw new Error(r.error.kind)
    return { set, file: String(i), payload: r.payload }
  })

const control = decodeAll('control', [
  ...fixtureStrings(FIXTURE_ROLES).flatMap((f) => (f.framed ? [f.framed] : [])),
  ...synthesize(120, 7),
])
const a = analyze(control)
const ctx = { source: { en: 'test data', zh: '測試資料' }, date: '2026-12-05', final: false }

describe('stats', () => {
  it('quantiles interpolate like R type 7', () => {
    expect(median([1, 2, 3, 4])).toBe(2.5)
    expect(quantile([0, 10], 0.1)).toBe(1)
    expect(Number.isNaN(median([]))).toBe(true)
  })
  it('apportion keeps the total and the proportions', () => {
    expect(apportion([1, 1, 2], 7)).toEqual([2, 2, 3])
    expect(apportion([0, 0], 3).reduce((x, y) => x + y)).toBe(3)
  })
})

describe('synthetic data', () => {
  it('is valid SC42 and deterministic per seed', () => {
    const s = synthesize(30, 3)
    expect(s).toEqual(synthesize(30, 3))
    for (const x of s) expect(decodeSync(x).ok).toBe(true)
  })
  it('the A0 fixtures encode, quiz-only has no payload', () => {
    const f = fixtureStrings(FIXTURE_ROLES)
    expect(f.filter((x) => x.framed === null).map((x) => x.role)).toEqual(['quiz-only'])
  })
})

describe('analysis', () => {
  it('thresholds are the median position: about half on each letter', () => {
    for (const axis of a.axes) {
      expect(axis.calibrated).toBe(Math.round(axis.positions.median))
      expect(axis.highShare.calibrated).toBeGreaterThanOrEqual(0.5)
      expect(axis.highShare.calibrated).toBeLessThan(0.6)
    }
  })
  it('the 16 types cover every code and count every eligible user once', () => {
    expect(allCodes()).toHaveLength(16)
    expect(new Set(allCodes()).size).toBe(16)
    const total = Object.values(a.types.calibrated).reduce((x, y) => x + y, 0)
    expect(total).toBe(a.personaEligible)
  })
  it('collab stays provisional (strings carry no GitHub data)', () => {
    const collab = a.features.find((f) => f.feature === 'collab')!
    expect(collab.keptProvisional).toBe(true)
    expect(collab.n).toBe(0)
  })
  it('celebrity counts add up and the hot list matches the limit', () => {
    const top1 = a.celebrity.rows.reduce((x, r) => x + r.top1, 0)
    const top3 = a.celebrity.rows.reduce((x, r) => x + r.top3, 0)
    expect(top1).toBe(a.celebrityEligible)
    expect(top3).toBe(3 * a.celebrityEligible)
    for (const h of a.celebrity.hot) expect(h.share).toBeGreaterThan(HOT_SHARE)
  })
  it('one real sample keeps the provisional mu/sigma', () => {
    const one = analyze(control.slice(0, 1))
    for (const f of one.features) expect(f.keptProvisional).toBe(true)
  })
})

describe('scale ends', () => {
  const linear = { raw: 'agent 14.2', lo: 0, hi: 600, weight: 1 }
  const heavy = { raw: 'agent 14.0', lo: 5, hi: 2000, transform: 'log10p1' as const, weight: 0.6 }
  const xs = Array.from({ length: 101 }, (_, i) => i * 10) // 0..1000

  it('propose p5 / p95 of the raw values', () => {
    expect(proposeScale(xs, linear)).toEqual({ lo: 50, hi: 950, log: false, kept: false })
  })
  it('take percentiles of a log10p1 input in log space, which gives the same raw ends', () => {
    const p = proposeScale(xs, heavy)
    expect(p).toMatchObject({ log: true, kept: false })
    expect(p.lo).toBeGreaterThanOrEqual(40)
    expect(p.lo).toBeLessThanOrEqual(50)
    expect(p.hi).toBeGreaterThanOrEqual(950)
    expect(p.hi).toBeLessThanOrEqual(960)
  })
  it('keep the current ends without data or spread', () => {
    expect(proposeScale([5], linear)).toMatchObject({ lo: 0, hi: 600, kept: true })
    expect(proposeScale([7, 7, 7], linear)).toMatchObject({ lo: 0, hi: 600, kept: true })
  })
  it('clip at most about 5% at each end of the control set after', () => {
    for (const axis of a.axes)
      for (const i of axis.inputs) {
        expect(i.atLoAfter).toBeLessThanOrEqual(0.06)
        expect(i.atHiAfter).toBeLessThanOrEqual(0.06)
      }
  })
  it('follow the mbti.json transforms: log10p1 on agent 14.0 and 14.1 only', () => {
    const logged = a.axes.flatMap((x) => x.inputs.filter((i) => i.proposed.log).map((i) => i.raw))
    expect(logged).toEqual(['agent 14.0', 'agent 14.1'])
    const energy = proposedRules(a.axes)[0]!
    expect(energy.scales.map((sc) => sc.transform)).toEqual(['log10p1', 'log10p1'])
  })
})

describe('patches', () => {
  it('rewrite USER_FEATURE_STATS and the comment, idempotently', () => {
    const src = readFileSync(join(ROOT, CALIBRATION_TS), 'utf8')
    const once = patchedCalibration(src, a, ctx)
    const night = a.features.find((f) => f.feature === 'night')!.calibrated
    expect(once).toContain(
      `night: { mu: ${night.mu}, sigma: ${night.sigma}, transform: 'identity' }`,
    )
    expect(once).toContain('D1 PIPELINE CHECK, NOT A CALIBRATION')
    expect(patchedCalibration(once, a, ctx)).toBe(once)
    const before = new Set(src.split('\n'))
    for (const line of once.split('\n').filter((l) => !before.has(l)))
      expect(line.length).toBeLessThanOrEqual(100)
  })
  it('rewrite the mbti.json scale ends and thresholds and keep valid JSON', () => {
    const json = JSON.parse(patchedMbti(readFileSync(join(ROOT, MBTI_JSON), 'utf8'), a, ctx)) as {
      axes: {
        code: string
        scales: { raw: string; lo: number; hi: number }[]
        threshold: { value: number; provisional: boolean }
      }[]
    }
    for (const axis of a.axes) {
      const rule = json.axes.find((x) => x.code === axis.code)!
      expect(rule.threshold).toMatchObject({ value: axis.calibrated, provisional: true })
      for (const i of axis.inputs)
        expect(rule.scales.find((sc) => sc.raw === i.raw)).toMatchObject({
          lo: i.proposed.lo,
          hi: i.proposed.hi,
        })
    }
  })
})

describe('report', () => {
  it('prints no per-sample numbers for a handful of real samples', () => {
    const real = analyze(control.slice(0, 1))
    const md = reportMarkdown({
      date: '2026-12-05',
      command: 'x',
      datasets: [
        { set: 'real', description: 'volunteer strings', files: 1, rejected: [], analysis: real },
        { set: 'control', description: 'test', files: control.length, rejected: [], analysis: a },
      ],
      basis: 'control',
      realCount: 1,
      realPrivate: '1 real sample decoded.',
      patchPaths: { calibration: 'c.patch', mbti: 'm.patch' },
    })
    expect(md).toContain('## Limitation')
    expect(md).not.toContain('## Real samples\n\n### Four persona axes')
    expect(md.match(/### Four persona axes/g)).toHaveLength(1)
  })
})
