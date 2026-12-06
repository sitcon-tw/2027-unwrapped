import { act1Copy } from '@unwrapped/content/copy/act1'
import { describe, expect, it } from 'vitest'

import { fixtureViewModel } from '@/routes/story/lab/fixtures'

import { firstAnswerStory } from './index'
import {
  CRAFTSMAN_DAYS,
  dateTimeText,
  daysAside,
  daysText,
  firstAnswerLayout,
  questionText,
} from './model'

describe('1.1 first answer', () => {
  it.each([
    ['full', true, 'both'],
    ['no-agent', true, 'commit'],
    ['no-github', true, 'both'],
    ['github-only', false, null],
    ['sparse', true, 'both'],
  ] as const)('under %s: available %s, layout %s', (role, expected, layout) => {
    const vm = fixtureViewModel(role)
    expect(firstAnswerStory.available(vm)).toBe(expected)
    expect(firstAnswerLayout(vm)?.kind ?? null).toBe(layout)
  })

  it('opens with the question, then the commit and the days between', () => {
    const layout = firstAnswerLayout(fixtureViewModel('full'))
    if (layout?.kind !== 'both') throw new Error('fixture')
    expect(questionText(layout.v)).toBe(
      '「幫我寫一個把 commit 時間畫成熱力圖的 script，用 Python 就好」',
    )
    expect(dateTimeText(layout.commit)).toBe(
      act1Copy.dateTime.text
        .replace('{month}', '1')
        .replace('{day}', '2')
        .replace('{time}', '01:13'),
    )
    expect(daysText(layout.v)).toBe(act1Copy.daysWithoutAgent.text.replace('{days}', '3'))
    // Three days is no craftsman, and the logs reach back to January: no aside.
    expect(daysAside(layout.v)).toBeNull()
    expect(layout.v.firstAgent).toEqual({ id: 1, name: 'Claude Code' })
  })

  it('calls a long wait a craftsman, and blames retention when the logs look cut', () => {
    const layout = firstAnswerLayout(fixtureViewModel('full'))
    if (layout?.kind !== 'both') throw new Error('fixture')
    const long = { ...layout.v, daysWithoutAgent: CRAFTSMAN_DAYS }
    expect(daysAside(long)).toBe(act1Copy.oldCraftsman.text)
    const sparse = firstAnswerLayout(fixtureViewModel('sparse'))
    if (sparse?.kind !== 'both') throw new Error('fixture')
    expect(daysAside(sparse.v)).toBe(
      act1Copy.historyCut.text
        .replace('{agent}', 'Claude Code')
        .replace('{month}', '11')
        .replace('{day}', '28'),
    )
  })

  it('falls back to the date when the question text is unknown', () => {
    const vm = fixtureViewModel('full')
    const fa = vm['first-answer']
    if (!fa.ok) throw new Error('fixture')
    const noText = {
      ...vm,
      'first-answer': { ok: true as const, value: { ...fa.value, firstAgentText: null } },
    }
    expect(firstAnswerStory.announce(noText)).toContain(act1Copy.firstAskNoText.text)
    const none = {
      ...vm,
      'first-answer': {
        ok: true as const,
        value: { ...fa.value, firstCommit: null, firstAgentRequest: null },
      },
    }
    expect(firstAnswerStory.available(none)).toBe(false)
  })

  it('never puts the question on the share card', () => {
    const vm = fixtureViewModel('full')
    const frame = firstAnswerStory.shareFrame!(vm)
    expect(frame.utmContent).toBe('story-first-answer')
    expect(JSON.stringify(frame.data)).not.toContain('熱力圖')
    expect(firstAnswerStory.announce(vm)).toContain('熱力圖')
  })
})
