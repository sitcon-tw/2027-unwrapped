import { act1Copy } from '@unwrapped/content/copy/act1'
import { availableFor, type StoryDefinition, type ViewModel } from '@unwrapped/model'

import { preloadStoryText, storyFrame } from '@/stories/common'

import { originText, techAgeAnnounce, techAgeValue } from './model'
import { techAgeScene } from './scene'
import { TechAge, TECH_AGE_MS } from './tech-age'

function shareFrame(vm: ViewModel) {
  const t = techAgeValue(vm)
  const scene = techAgeScene(vm)
  if (!t) return storyFrame('tech-age', 1, scene, { kicker: null, hero: '' })
  return storyFrame('tech-age', 1, scene, {
    kicker: act1Copy.techAgeLabel.text,
    hero: String(t.birthYear),
    heroUnit: act1Copy.techAgeUnit.text,
    support: [originText(t)],
  })
}

export const stackAgeStory: StoryDefinition = {
  id: 'tech-age',
  act: 1,
  duration: TECH_AGE_MS,
  available: (vm) => availableFor('tech-age')(vm) && techAgeValue(vm) !== null,
  scene: techAgeScene,
  prepare: (vm) => {
    const t = techAgeValue(vm)
    return preloadStoryText([
      act1Copy.techAgeLabel.text,
      act1Copy.techAgeUnit.text,
      t ? originText(t) : null,
    ])
  },
  Component: TechAge,
  shareFrame,
  announce: techAgeAnnounce,
}
