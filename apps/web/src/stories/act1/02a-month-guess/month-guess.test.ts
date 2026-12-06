import { describe, expect, it } from 'vitest'

import { fixtureViewModel } from '@/routes/story/lab/fixtures'

import { monthGuessStory } from './index'
import { answerText, guessValue, peakText } from './model'

describe('1.2 month guess', () => {
  it.each([
    ['full', true],
    ['no-agent', true],
    ['no-github', true],
    ['github-only', true],
    ['sparse', false],
  ] as const)('under %s: available %s', (role, expected) => {
    expect(monthGuessStory.available(fixtureViewModel(role))).toBe(expected)
  })

  it('offers four months with the busiest one among them', () => {
    const g = guessValue(fixtureViewModel('full'))!
    expect(g.unit).toBe('lines')
    expect(g.peak).toBe(11)
    expect(g.options).toHaveLength(4)
    expect(g.options).toContain(11)
    expect(new Set(g.options).size).toBe(4)
    expect(answerText(g)).toContain('11')
    expect(peakText(g)).toContain('23,736')
  })

  it('shares the answer, never the guess', () => {
    const frame = monthGuessStory.shareFrame!(fixtureViewModel('full'))
    expect(frame.utmContent).toBe('story-month-guess')
    expect(frame.data.hero).toContain('11')
  })
})
