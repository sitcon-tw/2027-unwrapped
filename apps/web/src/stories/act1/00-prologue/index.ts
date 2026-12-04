import { act1Copy } from '@unwrapped/content/copy/act1'
import { availableFor, type StoryDefinition, type ViewModel } from '@unwrapped/model'

import { actScene, preloadStoryText, storyFrame } from '@/stories/common'

import { etaDoneText, prologueSeconds } from './copy'
import { Prologue, PROLOGUE_MS } from './prologue'

/** Far from the galaxy, nothing lit yet; the page lights it (storyboard P0). */
function prologueScene(vm: ViewModel) {
  return actScene(vm, { act: 0, camera: { zoom: 0.55 }, nebula: 0.7, litRatio: 0 })
}

export const prologueStory: StoryDefinition = {
  id: 'prologue-computing',
  act: 0,
  duration: PROLOGUE_MS,
  available: availableFor('prologue-computing'),
  scene: prologueScene,
  prepare: (vm) => preloadStoryText([act1Copy.etaLong.text, etaDoneText(prologueSeconds(vm))]),
  Component: Prologue,
  shareFrame: (vm) =>
    storyFrame('prologue-computing', 0, prologueScene(vm), {
      kicker: null,
      hero: etaDoneText(prologueSeconds(vm)),
      meter: 1,
    }),
  announce: () => act1Copy.etaLong.text,
}
