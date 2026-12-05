import { act3Copy } from '@unwrapped/content/copy/act3'
import { availableFor, type StoryDefinition } from '@unwrapped/model'

import { preloadStoryText } from '@/stories/common'

import { verdictScene } from '../common/scene'
import { answersText, fromText, quote, T32_TIMING, verdictAnnounce, verdictsValue } from './model'
import { verdictShareFrame } from './share'
import { Verdict } from './verdict'

export const verdictStory: StoryDefinition = {
  id: 'agent-verdict',
  act: 3,
  duration: 'interactive',
  // Storyboard 3.2: 120 / 2400 / 3000 / 3200 / 4400.
  interactive: T32_TIMING,
  available: (vm) => availableFor('agent-verdict')(vm) && verdictsValue(vm) !== null,
  scene: verdictScene,
  prepare: (vm) => {
    const v = verdictsValue(vm)
    return preloadStoryText([
      act3Copy.verdictListen.text,
      act3Copy.verdictPick.text,
      ...(v ? [answersText(v), fromText(v), ...v.items.map((i) => quote(i.text))] : []),
    ])
  },
  Component: Verdict,
  shareFrame: verdictShareFrame,
  announce: verdictAnnounce,
}
