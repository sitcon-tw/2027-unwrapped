import { act1Copy } from '@unwrapped/content/copy/act1'
import { availableFor, type StoryDefinition, type ViewModel } from '@unwrapped/model'

import { preloadStoryText, storyFrame } from '@/stories/common'
import { loadIllustration } from '@/stories/common/illustration'

import { relationAnnounce, relationBadge, relationName, relationValue, relationWhy } from './model'
import { Relationship, RELATIONSHIP_MS } from './relationship'
import { relationScene } from './scene'

/** The page's last frame: the relit planet for ON_AND_OFF. */
const lastScene = (vm: ViewModel) => relationScene(vm, relationValue(vm)?.code ?? null, true)

function shareFrame(vm: ViewModel) {
  const r = relationValue(vm)
  const scene = lastScene(vm)
  if (!r) return storyFrame('relationship-status', 1, scene, { kicker: null, hero: '' })
  return storyFrame('relationship-status', 1, scene, {
    kicker: act1Copy.relationLabel.text,
    hero: relationName(r),
    support: [relationWhy(r)],
    illustration: { name: relationBadge(r) },
  })
}

export const relationshipStory: StoryDefinition = {
  id: 'relationship-status',
  act: 1,
  duration: RELATIONSHIP_MS,
  available: (vm) => availableFor('relationship-status')(vm) && relationValue(vm) !== null,
  scene: (vm) => relationScene(vm, relationValue(vm)?.code ?? null),
  prepare: async (vm) => {
    const r = relationValue(vm)
    await Promise.all([
      preloadStoryText([
        act1Copy.relationLabel.text,
        r ? relationName(r) : null,
        r ? relationWhy(r) : null,
      ]),
      r ? loadIllustration(relationBadge(r)).catch(() => {}) : null,
    ])
  },
  Component: Relationship,
  shareFrame,
  announce: relationAnnounce,
}
