import { act1Copy } from '@unwrapped/content/copy/act1'
import { availableFor, type StoryDefinition, type ViewModel } from '@unwrapped/model'

import { preloadStoryText, storyFrame } from '@/stories/common'
import { loadIllustration } from '@/stories/common/illustration'

import { placeAnnounce, placeIllustration, placeName, placeValue, placeWhy } from './model'
import { Place, PLACE_MS } from './place'
import { placeScene } from './scene'

function shareFrame(vm: ViewModel) {
  const p = placeValue(vm)
  const scene = placeScene(vm)
  if (!p) return storyFrame('coding-place', 1, scene, { kicker: null, hero: '' })
  return storyFrame('coding-place', 1, scene, {
    kicker: act1Copy.placeLabel.text,
    hero: placeName(p),
    support: [placeWhy(p)],
    illustration: { name: placeIllustration(p) },
  })
}

export const placeStory: StoryDefinition = {
  id: 'coding-place',
  act: 1,
  duration: PLACE_MS,
  available: (vm) => availableFor('coding-place')(vm) && placeValue(vm) !== null,
  scene: placeScene,
  prepare: async (vm) => {
    const p = placeValue(vm)
    await Promise.all([
      preloadStoryText([act1Copy.placeLabel.text, p ? placeName(p) : null, p ? placeWhy(p) : null]),
      p ? loadIllustration(placeIllustration(p)).catch(() => {}) : null,
    ])
  },
  Component: Place,
  shareFrame,
  announce: placeAnnounce,
}
