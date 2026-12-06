import { act1Copy } from '@unwrapped/content/copy/act1'
import { availableFor, type StoryDefinition, type ViewModel } from '@unwrapped/model'

import { preloadStoryText, storyFrame } from '@/stories/common'

import { totalsText, trendText, yearAnnounce, yearValue } from './model'
import { yearScene } from './scene'
import { YearOfAnswers, YEAR_MS } from './year-of-answers'

function shareFrame(vm: ViewModel) {
  const y = yearValue(vm)
  const scene = yearScene(vm)
  if (!y) return storyFrame('year-in-answers', 1, scene, { kicker: null, hero: '' })
  const trend = trendText(y)
  return storyFrame('year-in-answers', 1, scene, {
    kicker: act1Copy.curveLabel.text,
    hero: trend ?? totalsText(y),
    support: trend ? [totalsText(y)] : [],
  })
}

export const yearOfAnswersStory: StoryDefinition = {
  id: 'year-in-answers',
  act: 1,
  duration: YEAR_MS,
  available: (vm) => availableFor('year-in-answers')(vm) && yearValue(vm) !== null,
  scene: (vm) => yearScene(vm),
  prepare: (vm) => {
    const y = yearValue(vm)
    return preloadStoryText([
      act1Copy.curveLabel.text,
      y ? trendText(y) : null,
      y ? totalsText(y) : null,
    ])
  },
  Component: YearOfAnswers,
  shareFrame,
  announce: yearAnnounce,
}
