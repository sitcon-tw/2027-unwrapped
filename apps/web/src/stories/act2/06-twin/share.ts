import { act2Copy } from '@unwrapped/content/copy/act2'
import type { CardSpec, TwinState, ViewModel } from '@unwrapped/model'

import { storyFrame } from '@/stories/common'

import { act2Scene } from '../common'
import { commandName, fromText } from './model'

/** 2.6: your planet and, far off, another star (the constellation line is drawn over them). */
export const twinScene = (vm: ViewModel) => act2Scene(vm, { twin: true })

/**
 * Only a matched twin is shareable (storyboard 2.6): line, city and the gifted command. A and
 * B have nothing to share, so they get no frame at all (no share button).
 */
export function twinShareFrame(vm: ViewModel, state: TwinState): CardSpec<'story'> | null {
  if (state.status !== 'matched') return null
  const cmd = commandName(state.match.giftCommand)
  return storyFrame('universe-twin', 2, twinScene(vm), {
    kicker: act2Copy.twinLabel.text,
    hero: fromText(state.match.city),
    support: [cmd ? `${act2Copy.twinGift.text} ${cmd}` : act2Copy.twinGift.text],
  })
}
