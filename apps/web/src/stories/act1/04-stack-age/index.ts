import { act1Copy } from '@unwrapped/content/copy/act1'
import { availableFor, type StoryDefinition, type ViewModel } from '@unwrapped/model'

import { preloadStoryText, storyFrame } from '@/stories/common'

import { culpritText, techAgeAnnounce, techAgeValue } from './model'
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
    support: [act1Copy.techAgeCulprits.text, ...t.culprits.map(culpritText)],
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
      act1Copy.techAgeCulprits.text,
      ...(t ? t.culprits.map(culpritText) : []),
    ])
  },
  Component: TechAge,
  shareFrame,
  announce: techAgeAnnounce,
}
