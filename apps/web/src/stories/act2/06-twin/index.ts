import { act2Copy } from '@unwrapped/content/copy/act2'
import { optinCopy } from '@unwrapped/content/copy/optin'
import type { StoryDefinition, ViewModel } from '@unwrapped/model'

import { store } from '@/data/store'
import { preloadStoryText, storyFrame } from '@/stories/common'

import { act2Scene, spoken } from '../common'
import { CITIES, commandName, fromText, twinValue, uploadNotes } from './model'
import { UniverseTwin } from './twin'

/** 2.6: your planet and, far off, another star (the constellation line is drawn over them). */
const twinScene = (vm: ViewModel) => act2Scene(vm, { twin: true })

/**
 * Only a matched twin is shareable (storyboard 2.6): line, city and the gifted
 * command. The state is live, so it is read from the store at share time.
 */
function shareFrame(vm: ViewModel) {
  const state = store.getState().twin.state
  const scene = twinScene(vm)
  if (state.status !== 'matched') {
    return storyFrame('universe-twin', 2, scene, { kicker: act2Copy.twinLabel.text, hero: '' })
  }
  const cmd = commandName(state.match.giftCommand)
  return storyFrame('universe-twin', 2, scene, {
    kicker: act2Copy.twinLabel.text,
    hero: fromText(state.match.city),
    support: [cmd ? `${act2Copy.twinGift.text} ${cmd}` : act2Copy.twinGift.text],
  })
}

/**
 * 2.6 你的宇宙雙胞胎. Interactive: waits on the invitation; an already joined
 * twin plays straight through. The player skips it when twins are off, the
 * backend is offline, or the user declined (availableWithServices).
 */
export const universeTwinStory: StoryDefinition = {
  id: 'universe-twin',
  act: 2,
  duration: 'interactive',
  available: (vm) => twinValue(vm) !== null,
  scene: twinScene,
  prepare: (vm) => {
    const t = twinValue(vm)
    return preloadStoryText([
      act2Copy.twinLabel.text,
      optinCopy.twinInvite.text,
      optinCopy.twinAdult.text,
      optinCopy.twinCityLabel.text,
      optinCopy.twinJoin.text,
      optinCopy.decline.text,
      optinCopy.twinWaiting.text,
      act2Copy.twinGift.text,
      ...uploadNotes(),
      CITIES.map((c) => c.name).join(''),
      t ? commandName(t.giftCommand) : null,
    ])
  },
  Component: UniverseTwin,
  shareFrame,
  announce: () => spoken(act2Copy.twinLabel.text, optinCopy.twinInvite.text),
}
