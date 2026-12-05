import { act3Copy } from '@unwrapped/content/copy/act3'
import { availableFor, type StoryDefinition, type ViewModel } from '@unwrapped/model'

import { store } from '@/data/store'
import { preloadStoryText, storyFrame } from '@/stories/common'

import { verdictScene } from '../common/scene'
import { answersText, fromText, quote, T32_TIMING, verdictAnnounce, verdictsValue } from './model'
import { Verdict } from './verdict'

/** Card C's lower half: the source and the picked verdict (the first until one is picked). */
function shareFrame(vm: ViewModel) {
  const v = verdictsValue(vm)
  const scene = verdictScene(vm)
  if (!v) return storyFrame('agent-verdict', 3, scene, { kicker: null, hero: '' })
  const picked = store.getState().selections.verdictIndex
  const item = v.items.find((i) => i.index === picked) ?? v.items[0]!
  return storyFrame('agent-verdict', 3, scene, {
    kicker: fromText(v),
    hero: quote(item.text),
  })
}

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
  shareFrame,
  announce: verdictAnnounce,
}
