import { act1Copy } from '@unwrapped/content/copy/act1'
import { describe, expect, it } from 'vitest'

import { fixtureViewModel } from '@/routes/story/lab/fixtures'

import { yearOfAnswersStory } from './index'
import { commitCountWindow, LIT_FROM, year42Text, yearParts, yearValue } from './model'
import { heroSizeClass, yearLit } from './year-of-answers'

describe('1.2 a year of answers', () => {
  it.each([
    ['full', true],
    ['no-agent', true],
    ['no-github', true],
    ['quiz-only', false],
    ['sparse', true],
  ] as const)('available under %s: %s', (role, expected) => {
    expect(yearOfAnswersStory.available(fixtureViewModel(role))).toBe(expected)
  })

  it('hides the 42nd commit below 42 commits', () => {
    const full = yearValue(fixtureViewModel('full'))!
    expect(year42Text(full)).toBe(
      act1Copy.year42.text.replace('{month}', '2').replace('{day}', '3').replace('{time}', '01:42'),
    )
    expect(year42Text(yearValue(fixtureViewModel('sparse'))!)).toBeNull()
  })

  it('uses GitHub contributions and drops days and lines without local git', () => {
    const y = yearValue(fixtureViewModel('full'))!
    const gh = {
      ...y,
      source: 'github' as const,
      commits: 1602,
      activeDays: null,
      linesAdded: null,
      linesDeleted: null,
    }
    expect(yearParts(gh)).toEqual([`1,602 ${act1Copy.yearCommitsUnit.text}`])
    expect(yearParts(y)).toHaveLength(3)
  })

  it('skips with no commits', () => {
    const vm = fixtureViewModel('full')
    const y = vm['year-in-answers']
    if (!y.ok) throw new Error('fixture')
    expect(
      yearOfAnswersStory.available({
        ...vm,
        'year-in-answers': { ok: true, value: { ...y.value, commits: 0 } },
      }),
    ).toBe(false)
  })

  it('lights particles 15% → 100% in step with the commit count-up', () => {
    const { start, end } = commitCountWindow(1337)
    expect(yearLit(0, 1337, false)).toBe(LIT_FROM)
    expect(yearLit(start, 1337, false)).toBe(LIT_FROM)
    const mid = yearLit((start + end) / 2, 1337, false)
    expect(mid).toBeGreaterThan(LIT_FROM)
    expect(mid).toBeLessThan(1)
    expect(yearLit(end, 1337, false)).toBe(1)
    expect(yearLit(0, 1337, true)).toBe(1)
  })

  it('announces three numbers and shares them with the 42 clue', () => {
    const vm = fixtureViewModel('full')
    const text = yearOfAnswersStory.announce(vm)
    expect(text).toContain('1,337')
    expect(text).toContain('214')
    expect(text).toContain('139,590')
    const frame = yearOfAnswersStory.shareFrame!(vm)
    expect(frame.data.hero).toBe('1,337')
    expect(frame.data.clue).not.toBeNull()
    expect(frame.scene.litRatio).toBe(1)
  })

  it('steps the hero size down for long numbers so six digits fit 375 px', () => {
    expect(heroSizeClass(7)).toBe('text-7xl')
    expect(heroSizeClass(1337)).toBe('text-7xl')
    expect(heroSizeClass(123456)).toBe('text-5xl')
    expect(heroSizeClass(12345)).toBe('text-6xl')
  })
})
