import { act1Copy } from '@unwrapped/content/copy/act1'
import { describe, expect, it } from 'vitest'

import { fixtureViewModel } from '@/routes/story/lab/fixtures'

import { firstAnswerStory } from './index'
import { dateTimeText, firstAnswerLayout } from './model'

describe('1.1 first answer', () => {
  it.each([
    ['full', true, 'both'],
    ['no-agent', true, 'commit'],
    ['no-github', true, 'both'],
    ['quiz-only', false, null],
    ['sparse', true, 'both'],
  ] as const)('under %s: available %s, layout %s', (role, expected, layout) => {
    const vm = fixtureViewModel(role)
    expect(firstAnswerStory.available(vm)).toBe(expected)
    expect(firstAnswerLayout(vm)?.kind ?? null).toBe(layout)
  })

  it('makes the agent date the hero when there is no git, and skips with neither', () => {
    const vm = fixtureViewModel('full')
    const fa = vm['first-answer']
    if (!fa.ok) throw new Error('fixture')
    const noGit = {
      ...vm,
      'first-answer': { ok: true as const, value: { ...fa.value, firstCommit: null } },
    }
    expect(firstAnswerLayout(noGit)?.kind).toBe('agent')
    const none = {
      ...vm,
      'first-answer': { ok: true as const, value: { firstCommit: null, firstAgentRequest: null } },
    }
    expect(firstAnswerStory.available(none)).toBe(false)
  })

  it('formats the moment in its own offset', () => {
    const vm = fixtureViewModel('full')
    const layout = firstAnswerLayout(vm)
    if (layout?.kind !== 'both') throw new Error('fixture')
    expect(dateTimeText(layout.commit)).toBe(
      act1Copy.dateTime.text
        .replace('{month}', '1')
        .replace('{day}', '2')
        .replace('{time}', '01:13'),
    )
  })

  it('announces both moments and shares both', () => {
    const vm = fixtureViewModel('full')
    const text = firstAnswerStory.announce(vm)
    expect(text).toContain(act1Copy.firstCommitLabel.text)
    expect(text).toContain(act1Copy.firstAgentLabel.text)
    const frame = firstAnswerStory.shareFrame!(vm)
    expect(frame.utmContent).toBe('story-first-answer')
    expect(frame.data.support).toHaveLength(2)
    expect(firstAnswerStory.announce(fixtureViewModel('no-agent'))).not.toContain(
      act1Copy.firstAgentLabel.text,
    )
  })

  it('lights only one particle, close up', () => {
    const scene = firstAnswerStory.scene(fixtureViewModel('full'))
    expect(scene.litRatio).toBeCloseTo(1 / 1337)
    expect(scene.camera.zoom).toBeGreaterThan(1)
    expect(scene.orbits.count).toBe(0)
  })
})
