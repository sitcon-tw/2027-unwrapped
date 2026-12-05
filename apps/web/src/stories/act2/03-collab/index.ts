import { act2Copy } from '@unwrapped/content/copy/act2'
import type { StoryDefinition, ViewModel } from '@unwrapped/model'

import { percent, preloadStoryText, storyFrame } from '@/stories/common'

import { collabText } from '@/cards/templates/labels'

import { act2Scene } from '../common'
import { CollabStyles } from './collab'
import { COLLAB_MS, collabAnnounce, collabValue, typeLine, typeName } from './model'

/** 2.3: the orbit itself is the chart (drawn over the planet); the universe keeps the planet lit. */
const collabScene = (vm: ViewModel) => act2Scene(vm, { focus: { target: 'overview' } })

function shareFrame(vm: ViewModel) {
  const c = collabValue(vm)
  const scene = collabScene(vm)
  if (!c) return storyFrame('collab-styles', 2, scene, { kicker: null, hero: '' })
  return storyFrame('collab-styles', 2, scene, {
    kicker: act2Copy.collabLabel.text,
    hero: `${percent(c.top.share)}%`,
    heroUnit: typeName(c.top.code),
    support: [typeLine(c.top.code)],
  })
}

/** 2.3 你和 Agent 們怎麼合作. Skipped without semantic or below 5 judged sessions. */
export const collabStylesStory: StoryDefinition = {
  id: 'collab-styles',
  act: 2,
  duration: COLLAB_MS,
  available: (vm) => collabValue(vm) !== null,
  scene: collabScene,
  prepare: (vm) => {
    const c = collabValue(vm)
    return preloadStoryText([
      act2Copy.collabLabel.text,
      c ? typeName(c.top.code) : null,
      c ? typeLine(c.top.code) : null,
      c ? c.distribution.map((d) => collabText(d.code)).join('') : null,
    ])
  },
  Component: CollabStyles,
  shareFrame,
  announce: collabAnnounce,
}
