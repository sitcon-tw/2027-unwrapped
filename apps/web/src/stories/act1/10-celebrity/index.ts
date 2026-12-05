import { act1Copy } from '@unwrapped/content/copy/act1'
import { availableFor, type StoryDefinition, type ViewModel } from '@unwrapped/model'

import { preloadStoryText, storyFrame } from '@/stories/common'

import { Celebrity, CELEBRITY_MS } from './celebrity'
import {
  celebrityAnnounce,
  celebrityValue,
  metaText,
  reasonTexts,
  similarityText,
  topMatches,
} from './model'
import { celebrityScene } from './scene'

/** Only the #1 card (card A adds your numbers and relationship). */
function shareFrame(vm: ViewModel) {
  const c = celebrityValue(vm)
  const top = c?.matches[0]
  const scene = celebrityScene(vm, c ? topMatches(c).length : 0)
  if (!top) return storyFrame('celebrity-match', 1, scene, { kicker: null, hero: '' })
  const reasons = reasonTexts(top)
  return storyFrame('celebrity-match', 1, scene, {
    kicker: act1Copy.celebLabel.text,
    hero: top.name,
    support: [
      metaText(top),
      `${act1Copy.celebSimilarity.text} ${similarityText(top)}`,
      ...(reasons.length > 0 ? [reasons.join(' · ')] : []),
      top.anecdote,
    ],
    clue: act1Copy.celebDisclaimer.text,
  })
}

export const celebrityStory: StoryDefinition = {
  id: 'celebrity-match',
  act: 1,
  duration: CELEBRITY_MS,
  available: (vm) => availableFor('celebrity-match')(vm) && celebrityValue(vm) !== null,
  scene: (vm) => celebrityScene(vm, 0),
  prepare: (vm) => {
    const c = celebrityValue(vm)
    return preloadStoryText([
      act1Copy.celebLabel.text,
      act1Copy.celebSimilarity.text,
      act1Copy.celebDisclaimer.text,
      ...(c
        ? topMatches(c).flatMap((m) => [m.name, metaText(m), m.anecdote, ...reasonTexts(m)])
        : []),
    ])
  },
  Component: Celebrity,
  shareFrame,
  announce: celebrityAnnounce,
}
