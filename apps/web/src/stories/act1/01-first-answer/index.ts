import { act1Copy } from '@unwrapped/content/copy/act1'
import { availableFor, type StoryDefinition, type ViewModel } from '@unwrapped/model'

import { preloadStoryText, storyFrame } from '@/stories/common'

import { FirstAnswer, FIRST_ANSWER_MS } from './first-answer'
import {
  dateOnlyText,
  dateTimeText,
  daysAside,
  daysText,
  firstAnswerAnnounce,
  firstAnswerLayout,
  questionText,
} from './model'
import { firstAnswerScene } from './scene'

/**
 * The card never carries the question itself (it is the user's own words): it shows the first
 * commit and the days without an agent instead.
 */
function shareFrame(vm: ViewModel) {
  const layout = firstAnswerLayout(vm)
  const final = firstAnswerScene(vm, layout?.kind === 'both')
  if (!layout) return storyFrame('first-answer', 1, final, { kicker: null, hero: '' })
  if (layout.kind === 'agent') {
    return storyFrame('first-answer', 1, final, {
      kicker: act1Copy.firstAgentLabel.text,
      hero: dateOnlyText(layout.agent),
      support: layout.v.firstAgent ? [layout.v.firstAgent.name] : [],
    })
  }
  const days = daysText(layout.v)
  const aside = daysAside(layout.v)
  return storyFrame('first-answer', 1, final, {
    kicker: act1Copy.firstCommitLabel.text,
    hero: dateTimeText(layout.commit),
    support: [
      ...(layout.kind === 'both'
        ? [act1Copy.firstAgentLabel.text, dateOnlyText(layout.agent)]
        : []),
      ...(days ? [days] : []),
    ],
    clue: aside,
  })
}

export const firstAnswerStory: StoryDefinition = {
  id: 'first-answer',
  act: 1,
  duration: FIRST_ANSWER_MS,
  available: (vm) => availableFor('first-answer')(vm) && firstAnswerLayout(vm) !== null,
  scene: (vm) => firstAnswerScene(vm, firstAnswerLayout(vm)?.kind === 'both'),
  prepare: (vm) => {
    const layout = firstAnswerLayout(vm)
    return preloadStoryText([
      act1Copy.firstAskLabel.text,
      act1Copy.firstAskNoText.text,
      act1Copy.firstCommitThen.text,
      act1Copy.firstCommitLabel.text,
      act1Copy.firstAgentWith.text,
      layout ? questionText(layout.v) : null,
      layout && layout.kind !== 'agent' ? dateTimeText(layout.commit) : null,
      layout && layout.kind !== 'commit' ? dateTimeText(layout.agent) : null,
      layout ? daysText(layout.v) : null,
      layout ? daysAside(layout.v) : null,
      layout?.v.firstAgent?.name ?? null,
    ])
  },
  Component: FirstAnswer,
  shareFrame,
  announce: firstAnswerAnnounce,
}
