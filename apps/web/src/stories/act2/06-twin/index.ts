import { act2Copy } from '@unwrapped/content/copy/act2'
import { optinCopy } from '@unwrapped/content/copy/optin'
import type { StoryDefinition, ViewModel } from '@unwrapped/model'

import { store } from '@/data/store'
import { preloadStoryText, storyFrame } from '@/stories/common'

import { spoken } from '../common'
import { CITIES, commandName, T26_TIMING, twinValue, uploadNotes } from './model'
import { twinScene, twinShareFrame } from './share'
import { UniverseTwin } from './twin'

/**
 * Only a matched twin is shareable (storyboard 2.6). The state is live, so it is read from the
 * store when the visit starts (`shareable`); a match made during the visit is offered by the
 * page itself (`setShareFrame`).
 */
const shareable = () => store.getState().twin.state.status === 'matched'

function shareFrame(vm: ViewModel) {
  return (
    twinShareFrame(vm, store.getState().twin.state) ??
    storyFrame('universe-twin', 2, twinScene(vm), { kicker: act2Copy.twinLabel.text, hero: '' })
  )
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
  // Storyboard 2.6: C plays 7s; B ends itself at 5s; declining moves on at once.
  interactive: T26_TIMING,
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
  shareable,
  shareFrame,
  announce: () => spoken(act2Copy.twinLabel.text, optinCopy.twinInvite.text),
}
