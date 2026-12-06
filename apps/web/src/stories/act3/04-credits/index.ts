import { act3Copy } from '@unwrapped/content/copy/act3'
import { availableFor, type StoryDefinition, type ViewModel } from '@unwrapped/model'

import { preloadStoryText, storyFrame } from '@/stories/common'

import { creditsScene } from '../common/scene'
import { Credits } from './credits'
import { CREDITS_CLOSINGS, CREDITS_MS, creditsAnnounce, eggLines, isEggFound } from './model'

/** The credits invite line; once the egg was found, the date and the two sums instead. */
function shareFrame(vm: ViewModel) {
  const scene = creditsScene(vm)
  if (isEggFound()) {
    return storyFrame('credits', 3, scene, {
      kicker: null,
      hero: act3Copy.eggDate.text,
      support: [...eggLines('multiply'), ...eggLines('add')],
    })
  }
  return storyFrame('credits', 3, scene, { kicker: null, hero: act3Copy.creditsInvite.text })
}

export const creditsStory: StoryDefinition = {
  id: 'credits',
  act: 3,
  duration: CREDITS_MS,
  available: availableFor('credits'),
  scene: creditsScene,
  prepare: () =>
    preloadStoryText([
      ...CREDITS_CLOSINGS.flatMap((c) => [c.lead, c.body]),
      act3Copy.creditsInvite.text,
      act3Copy.creditsClue.text,
      ...eggLines('multiply'),
      ...eggLines('add'),
      ...eggLines('date'),
    ]),
  Component: Credits,
  shareFrame,
  announce: creditsAnnounce,
}
