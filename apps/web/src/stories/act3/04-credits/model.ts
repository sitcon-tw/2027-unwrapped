import { act3Copy } from '@unwrapped/content/copy/act3'
import type { ViewModel } from '@unwrapped/model'

export const CREDITS_MS = 9500

/** Storyboard 3.4 timeline (ms). Step 1: closing quote; Step 2: SITCON 2027 invite. */
export const T34 = {
  closing: 360,
  closingBody: 1100,
  closingExit: 4800,
  invite: 5300,
  clue: 1200,
} as const

export interface CreditsClosing {
  readonly lead: string
  readonly body: string
}

export const CREDITS_CLOSINGS: readonly CreditsClosing[] = [
  { lead: act3Copy.creditsClose1a.text, body: act3Copy.creditsClose1b.text },
  { lead: act3Copy.creditsClose2a.text, body: act3Copy.creditsClose2b.text },
  { lead: act3Copy.creditsClose3a.text, body: act3Copy.creditsClose3b.text },
] as const

export function pickCreditsClosing(random: () => number = Math.random): CreditsClosing {
  const index = Math.floor(random() * CREDITS_CLOSINGS.length)
  return CREDITS_CLOSINGS[Math.min(Math.max(index, 0), CREDITS_CLOSINGS.length - 1)]!
}

/** Taps on the 42 that set off the egg (PLAN: 13). */
export const EGG_TAPS = 13

/** The egg's three lines, from the 13th tap: multiply, add, then the date that stays. */
export const EGG = {
  add: 2400,
  date: 4200,
  /** The story holds this long after the date appears, then plays on. */
  after: 3000,
} as const

export type EggStage = 'multiply' | 'add' | 'date'

export function eggLines(stage: EggStage): readonly string[] {
  switch (stage) {
    case 'multiply':
      return [act3Copy.eggMultiply.text, act3Copy.eggMultiplyNote.text]
    case 'add':
      return [act3Copy.eggAdd.text]
    case 'date':
      return [act3Copy.eggDate.text]
  }
}

/** Found during this page lifetime: the share frame then shows the egg (memory only). */
let eggFound = false

export function markEggFound(): void {
  eggFound = true
}

export function isEggFound(): boolean {
  return eggFound
}

/** Test hook. */
export function resetEggForTests(): void {
  eggFound = false
}

export function creditsAnnounce(vm: ViewModel): string {
  return vm.credits.ok ? act3Copy.creditsInvite.text : ''
}
