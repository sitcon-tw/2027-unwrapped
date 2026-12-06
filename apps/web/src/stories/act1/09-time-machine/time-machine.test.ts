import { act1Copy } from '@unwrapped/content/copy/act1'
import { describe, expect, it } from 'vitest'

import { fixtureViewModel } from '@/routes/story/lab/fixtures'

import { timeMachineStory } from './index'
import { sparkPath, sparkPoints, timeMachineValue } from './model'

describe('1.9 time machine', () => {
  it.each([
    ['full', true],
    ['no-agent', true],
    ['no-github', false],
    ['github-only', true],
    ['sparse', false],
  ] as const)('available under %s: %s', (role, expected) => {
    expect(timeMachineStory.available(fixtureViewModel(role))).toBe(expected)
  })

  it('skips when the first repo is from this year', () => {
    const vm = fixtureViewModel('full')
    const t = vm['time-machine']
    if (!t.ok) throw new Error('fixture')
    expect(
      timeMachineStory.available({
        ...vm,
        'time-machine': { ok: true, value: { ...t.value, firstRepoYear: 2026 } },
      }),
    ).toBe(false)
  })

  it('scales the sparkline to the busiest year, one point per year', () => {
    const t = timeMachineValue(fixtureViewModel('full'))!
    const points = sparkPoints(t.byYear, 100, 50)
    expect(points).toHaveLength(8)
    expect(points[0]!.x).toBe(0)
    expect(points[7]).toEqual({ x: 100, y: 0 })
    expect(sparkPath(points).startsWith('M0.0 ')).toBe(true)
  })

  it('announces and shares the year', () => {
    const vm = fixtureViewModel('full')
    const text = timeMachineStory.announce(vm)
    expect(text.startsWith(`${act1Copy.timeMachineLabel.text} 2019`)).toBe(true)
    // The six latest years, each with its top repo.
    expect(text).toContain('2021 hackmd-to-slides')
    expect(text).toContain('2026 unwrapped-demo')
    expect(text).not.toContain('2019 hello-world')
    expect(timeMachineStory.shareFrame!(vm).data.hero).toBe('2019')
    expect(timeMachineStory.shareFrame!(vm).data.support).toContain('2026  unwrapped-demo')
  })
})
