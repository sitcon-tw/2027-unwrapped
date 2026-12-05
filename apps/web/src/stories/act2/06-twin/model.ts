import commandsDict from '@unwrapped/codec/dict/commands.json' with { type: 'json' }
import { act2Copy } from '@unwrapped/content/copy/act2'
import { optinCopy } from '@unwrapped/content/copy/optin'
import citiesData from '@unwrapped/content/data/cities.json' with { type: 'json' }
import type { TwinState, UniverseTwinVM, ViewModel } from '@unwrapped/model'

import { fill } from '@/stories/common'
import { progressWindow } from '@/stories/engine/timeline'

import { spoken } from '../common'

/** Storyboard 2.6 timelines (ms). Invite: main phase. Waiting / matched: reveal phase. */
export const T26 = {
  label: 120,
  invite: 360,
  controls: 600,
  notes: 680,
  buttons: 760,
  /** B and C, from the start of the reveal phase. */
  star: 360,
  waiting: 600,
  line: 360,
  lineDraw: 900,
  cityAfterLine: 120,
  giftAfterCity: 400,
  /** Storyboard 2.6: B (waiting) shows for 5s, C (matched) for 7s, from the reveal's start. */
  waitingMs: 5000,
  matchedMs: 7000,
} as const

/**
 * Interactive phase lengths (`StoryDefinition.interactive`). The lengths are static, so the
 * reveal is C's 7s and B ends itself early at 5s (`advanceNow`, see `WAITING_END`).
 */
export const T26_TIMING = { revealMs: T26.matchedMs } as const

/** The timeline spec this story plays on, for `progressWindow` outside the player. */
export const T26_SPEC = { kind: 'interactive', ...T26_TIMING } as const

/** Progress at which B (waiting) has had its 5s and the story moves on. */
export const WAITING_END = progressWindow(T26_SPEC, T26.waitingMs, 0, 'reveal')[0]

export const CITIES: readonly { code: string; name: string }[] = citiesData.cities.map((c) => ({
  code: c.code,
  name: c.name_zh,
}))

const COMMANDS = new Map(commandsDict.entries.map((e) => [e.id, e.name]))

export function cityName(code: string): string | null {
  return CITIES.find((c) => c.code === code)?.name ?? null
}

export function commandName(id: number): string | null {
  return COMMANDS.get(id) ?? null
}

/**
 * Twin data from the view-model. Needs agent data, and a command to gift
 * (no shell module, nothing to send: the story is left out, C3 decision 3b).
 */
export function twinValue(vm: ViewModel): (UniverseTwinVM & { giftCommand: number }) | null {
  const s = vm['universe-twin']
  if (!s.ok || !vm.meta.has.agent || s.value.giftCommand === null) return null
  return { ...s.value, giftCommand: s.value.giftCommand }
}

/** Which of the storyboard's states the page shows for this twin state. */
export type TwinView = 'invite' | 'waiting' | 'matched' | 'none'

export function twinView(state: TwinState): TwinView {
  switch (state.status) {
    case 'waiting':
      return 'waiting'
    case 'matched':
      return 'matched'
    case 'declined':
      return 'none'
    default:
      // not-joined, joining, and a failed join all keep the invitation.
      return 'invite'
  }
}

/** "在臺中市" */
export function fromText(cityCode: string): string {
  return fill(act2Copy.twinFrom.text, { city: cityName(cityCode) ?? cityCode })
}

/** The upload note: what is sent, that there is no contact, and how long it is kept. */
export function uploadNotes(): string[] {
  return [
    fill(optinCopy.uploads.text, { fields: optinCopy.twinFields.text }),
    optinCopy.twinNoContact.text,
    optinCopy.keepUntilEvent.text,
  ]
}

/** aria-live text per state (storyboard 2.6 accessibility). */
export function twinStateAnnounce(state: TwinState): string {
  switch (twinView(state)) {
    case 'waiting':
      return optinCopy.twinWaiting.text
    case 'matched': {
      if (state.status !== 'matched') return ''
      const cmd = commandName(state.match.giftCommand)
      return spoken(
        act2Copy.twinLabel.text,
        fromText(state.match.city),
        act2Copy.twinGift.text,
        cmd,
      )
    }
    case 'invite':
      return spoken(act2Copy.twinLabel.text, optinCopy.twinInvite.text)
    default:
      return ''
  }
}

/** Ready to join: 18+ ticked and a city picked (storyboard 2.6 table A). */
export function canJoin(adult: boolean, city: string): boolean {
  return adult && CITIES.some((c) => c.code === city)
}
