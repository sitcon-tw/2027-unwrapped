import { act2Copy } from '@unwrapped/content/copy/act2'
import type { StoryDefinition, ViewModel } from '@unwrapped/model'

import { preloadStoryText, storyFrame } from '@/stories/common'

import { AngerReasons } from './anger'
import {
  ANGER_MS,
  angerAnnounce,
  angerAvailable,
  angerValue,
  loopText,
  peakText,
  quoteText,
  topReason,
} from './model'
import { angerScene } from './scene'

function shareFrame(vm: ViewModel) {
  const a = angerValue(vm)
  const top = a ? topReason(a) : null
  const scene = angerScene(vm)
  if (!a || !top) return storyFrame('anger-reasons', 2, scene, { kicker: null, hero: '' })
  const peak = peakText(a)
  return storyFrame('anger-reasons', 2, scene, {
    kicker: act2Copy.angerLabel.text,
    hero: quoteText(a),
    heroUnit: `${top.pct}%`,
    support: peak ? [peak] : [],
  })
}

/** 2.2 你最常對 Agent 生氣的理由. Skipped without semantic or below 10 angry messages. */
export const angerReasonsStory: StoryDefinition = {
  id: 'anger-reasons',
  act: 2,
  duration: ANGER_MS,
  available: angerAvailable,
  scene: angerScene,
  prepare: (vm) => {
    const a = angerValue(vm)
    return preloadStoryText([
      act2Copy.angerLabel.text,
      a ? quoteText(a) : null,
      a ? peakText(a) : null,
      a ? loopText(a) : null,
    ])
  },
  Component: AngerReasons,
  shareFrame,
  announce: angerAnnounce,
}
