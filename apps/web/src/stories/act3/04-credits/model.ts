import { act3Copy } from '@unwrapped/content/copy/act3'
import type { ViewModel } from '@unwrapped/model'

export const CREDITS_MS = 8000

/** Storyboard 3.4 timeline (ms). The egg runs on its own clock while the story holds. */
export const T34 = {
  line: 360,
  clue: 1200,
} as const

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
  return vm.credits.ok ? act3Copy.credits.text : ''
}
