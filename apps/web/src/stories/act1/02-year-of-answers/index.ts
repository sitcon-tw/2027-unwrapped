import { act1Copy } from '@unwrapped/content/copy/act1'
import { availableFor, type StoryDefinition, type ViewModel } from '@unwrapped/model'

import { formatNumber, preloadStoryText, storyFrame } from '@/stories/common'

import { linesChanged, year42Text, yearAnnounce, yearValue } from './model'
import { yearScene } from './scene'
import { YearOfAnswers, YEAR_MS } from './year-of-answers'

function shareFrame(vm: ViewModel) {
  const y = yearValue(vm)
  const scene = yearScene(vm, 1)
  if (!y) return storyFrame('year-in-answers', 1, scene, { kicker: null, hero: '' })
  const lines = linesChanged(y)
  return storyFrame('year-in-answers', 1, scene, {
    kicker: null,
    hero: formatNumber(y.commits),
    heroUnit: act1Copy.yearCommitsUnit.text,
    support: [
      ...(y.source === 'git' && y.activeDays !== null
        ? [`${formatNumber(y.activeDays)} ${act1Copy.yearActiveDaysUnit.text}`]
        : []),
      ...(lines !== null ? [`${formatNumber(lines)} ${act1Copy.yearLinesUnit.text}`] : []),
    ],
    // Kept on the card: whoever sees it asks "what is 42?".
    clue: year42Text(y),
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
      act1Copy.yearCommitsUnit.text,
      act1Copy.yearActiveDaysUnit.text,
      act1Copy.yearLinesUnit.text,
      y ? year42Text(y) : null,
    ])
  },
  Component: YearOfAnswers,
  shareFrame,
  announce: yearAnnounce,
}
