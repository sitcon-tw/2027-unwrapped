import { act1Copy } from '@unwrapped/content/copy/act1'
import { availableFor, type StoryDefinition, type ViewModel } from '@unwrapped/model'

import { preloadStoryText, storyFrame } from '@/stories/common'

import { FirstAnswer, FIRST_ANSWER_MS } from './first-answer'
import { dateOnlyText, dateTimeText, firstAnswerAnnounce, firstAnswerLayout } from './model'
import { firstAnswerScene } from './scene'

function shareFrame(vm: ViewModel) {
  const layout = firstAnswerLayout(vm)
  const final = firstAnswerScene(vm, layout?.kind === 'both')
  if (!layout) return storyFrame('first-answer', 1, final, { kicker: null, hero: '' })
  if (layout.kind === 'agent') {
    return storyFrame('first-answer', 1, final, {
      kicker: act1Copy.firstAgentLabel.text,
      hero: dateOnlyText(layout.agent),
    })
  }
  return storyFrame('first-answer', 1, final, {
    kicker: act1Copy.firstCommitLabel.text,
    hero: dateTimeText(layout.commit),
    support:
      layout.kind === 'both' ? [act1Copy.firstAgentLabel.text, dateOnlyText(layout.agent)] : [],
  })
}

export const firstAnswerStory: StoryDefinition = {
  id: 'first-answer',
  act: 1,
  duration: FIRST_ANSWER_MS,
  available: (vm) => availableFor('first-answer')(vm) && firstAnswerLayout(vm) !== null,
  scene: (vm) => firstAnswerScene(vm),
  prepare: (vm) => {
    const layout = firstAnswerLayout(vm)
    return preloadStoryText([
      act1Copy.firstCommitLabel.text,
      act1Copy.firstAgentLabel.text,
      layout && layout.kind !== 'agent' ? dateTimeText(layout.commit) : null,
      layout && layout.kind !== 'commit' ? dateOnlyText(layout.agent) : null,
    ])
  },
  Component: FirstAnswer,
  shareFrame,
  announce: firstAnswerAnnounce,
}
