import { act1Copy } from '@unwrapped/content/copy/act1'
import { describe, expect, it } from 'vitest'

import { fixtureViewModel } from '@/routes/story/lab/fixtures'

import { stackAgeStory } from './index'
import { techAgeValue } from './model'

describe('1.4 tech age', () => {
  it.each([
    ['full', true],
    ['no-agent', true],
    ['no-github', true],
    ['quiz-only', false],
    // Fewer than three scored tools and languages.
    ['sparse', false],
  ] as const)('available under %s: %s', (role, expected) => {
    expect(stackAgeStory.available(fixtureViewModel(role))).toBe(expected)
  })

  it('skips below three scored tools even when the section exists', () => {
    const vm = fixtureViewModel('full')
    const t = vm['tech-age']
    if (!t.ok) throw new Error('fixture')
    expect(
      stackAgeStory.available({
        ...vm,
        'tech-age': { ok: true, value: { ...t.value, scored: 2 } },
      }),
    ).toBe(false)
  })

  it('announces the year and both culprits with their birth years', () => {
    const vm = fixtureViewModel('full')
    const text = stackAgeStory.announce(vm)
    expect(text).toContain(`2006${act1Copy.techAgeUnit.text}`)
    // A language you write and a command you use, from different decades: each with its year.
    expect(text).toContain('你寫的 Python 來自 1991 年')
    expect(text).toContain('你用的 make 來自 1976 年')
    const frame = stackAgeStory.shareFrame!(vm)
    expect(frame.data.hero).toBe('2006')
    expect(techAgeValue(vm)?.culprits).toHaveLength(2)
  })
})
