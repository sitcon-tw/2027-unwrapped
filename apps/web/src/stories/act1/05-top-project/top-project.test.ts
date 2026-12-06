import { act1Copy } from '@unwrapped/content/copy/act1'
import { describe, expect, it } from 'vitest'

import { fixtureViewModel } from '@/routes/story/lab/fixtures'

import { topProjectStory } from './index'
import { nameParts, shareText, stats, topProjectValue } from './model'

describe('1.5 your top project', () => {
  it.each([
    ['full', true],
    ['no-agent', true],
    ['no-github', true],
    ['github-only', false],
    ['sparse', false],
  ] as const)('under %s: available %s', (role, expected) => {
    expect(topProjectStory.available(fixtureViewModel(role))).toBe(expected)
  })

  it('names the repo and how much of the year it got', () => {
    const t = topProjectValue(fixtureViewModel('full'))!
    expect(nameParts(t)).toEqual({ owner: 'nat1an', repo: 'unwrapped-demo' })
    expect(shareText(t)).toBe(act1Copy.topProjectShare.text.replace('{pct}', '38'))
    expect(stats(t).map((s) => s.value)).toEqual(['148 天', '71,240 行'])
    expect(t.language).toBe('TypeScript')
  })

  it('calls a repo nothing could name your repo, never a private one', () => {
    const t = topProjectValue(fixtureViewModel('no-github'))!
    expect(nameParts(t)).toEqual({ owner: null, repo: act1Copy.unnamedRepo.text })
  })
})
