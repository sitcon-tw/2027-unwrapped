import { act1Copy, languageQuips } from '@unwrapped/content/copy/act1'
import { describe, expect, it } from 'vitest'

import { fixtureViewModel } from '@/routes/story/lab/fixtures'

import { universeStory } from './index'
import { compositionValue, heroText, languageText, newLanguagesText, quipText, rows } from './model'

describe('1.3 your languages', () => {
  it.each([
    ['full', true, true],
    ['no-agent', true, true],
    ['no-github', true, true],
    ['github-only', false, false],
    ['sparse', true, false],
  ] as const)('under %s: available %s, babel fish %s', (role, expected, babel) => {
    const vm = fixtureViewModel(role)
    expect(universeStory.available(vm)).toBe(expected)
    expect(compositionValue(vm)?.babelFish ?? false).toBe(babel)
  })

  it('leads with the top language share and its quip', () => {
    const c = compositionValue(fixtureViewModel('full'))!
    const top = c.planets[0]!
    expect(heroText(top)).toBe('48%')
    expect(languageText(top)).toBe(act1Copy.langIs.text.replace('{language}', 'TypeScript'))
    expect(quipText(top)).toBe(languageQuips.typescript.text)
    expect(rows(c).length).toBeLessThanOrEqual(5)
  })

  it('names the languages GitHub first saw this year', () => {
    expect(newLanguagesText(compositionValue(fixtureViewModel('full'))!)).toBe(
      act1Copy.langNew.text.replace('{languages}', 'Rust、Zig'),
    )
    expect(newLanguagesText(compositionValue(fixtureViewModel('no-github'))!)).toBeNull()
  })

  it('falls back to the default quip for a language without one', () => {
    expect(quipText({ languageId: 999, key: 'other', name: 'X', share: 10 })).toBe(
      act1Copy.langQuipDefault.text,
    )
  })
})
