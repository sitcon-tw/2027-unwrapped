import { act1Copy } from '@unwrapped/content/copy/act1'
import { availableFor, type StoryDefinition } from '@unwrapped/model'

import { preloadStoryText, storyFrame } from '@/stories/common'

import { etaDoneText, prologueSeconds } from './copy'
import { Prologue, PROLOGUE_MS } from './prologue'
import { prologueScene } from './scene'

export const prologueStory: StoryDefinition = {
  id: 'prologue-computing',
  act: 0,
  duration: PROLOGUE_MS,
  available: availableFor('prologue-computing'),
  scene: prologueScene,
  prepare: (vm) =>
    preloadStoryText([
      act1Copy.etaLong.text,
      etaDoneText(prologueSeconds(vm)),
      act1Copy.etaLaunch.text,
    ]),
  Component: Prologue,
  shareFrame: (vm) =>
    storyFrame('prologue-computing', 0, prologueScene(vm), {
      kicker: null,
      hero: etaDoneText(prologueSeconds(vm)),
      meter: 1,
    }),
  announce: () => act1Copy.etaLong.text,
}
