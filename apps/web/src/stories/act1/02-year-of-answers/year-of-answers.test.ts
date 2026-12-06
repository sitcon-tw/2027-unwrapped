import { act1Copy } from '@unwrapped/content/copy/act1'
import { describe, expect, it } from 'vitest'

import { fixtureViewModel } from '@/routes/story/lab/fixtures'

import { yearOfAnswersStory } from './index'
import { barScale, totalsText, trendText, year42Text, yearValue } from './model'

describe('1.2b your year', () => {
  it.each([
    ['full', true],
    ['no-agent', true],
    ['no-github', true],
    ['github-only', true],
    ['sparse', true],
  ] as const)('under %s: available %s', (role, expected) => {
    expect(yearOfAnswersStory.available(fixtureViewModel(role))).toBe(expected)
  })

  it('draws twelve bars scaled to the peak month and names the trend', () => {
    const y = yearValue(fixtureViewModel('full'))!
    expect(y.curve?.months).toHaveLength(12)
    expect(barScale(y.curve!, 10)).toBe(1)
    expect(barScale(y.curve!, 0)).toBeLessThan(0.3)
    expect(trendText(y)).toBe(act1Copy.trendRising.text.replace('{ratio}', '2.2'))
    const na = yearValue(fixtureViewModel('no-agent'))!
    expect(trendText(na)).toBe(act1Copy.trendFalling.text)
  })

  it('keeps the totals as a quiet line and the 42 clue', () => {
    const y = yearValue(fixtureViewModel('full'))!
    expect(totalsText(y)).toContain('1,337')
    expect(totalsText(y)).toContain('214')
    expect(year42Text(y)).not.toBeNull()
    // sparse has no curve (two active months): the chart drops, the totals stay.
    const sparse = yearValue(fixtureViewModel('sparse'))!
    expect(sparse.curve).toBeNull()
    expect(trendText(sparse)).toBeNull()
  })
})
