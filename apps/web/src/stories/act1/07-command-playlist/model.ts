import { act1Copy } from '@unwrapped/content/copy/act1'
import type { CommandPlaylistVM, CommandVM, ViewModel } from '@unwrapped/model'

import { fill, formatNumber } from '@/stories/common'
import { interactiveTimeline } from '@/stories/engine/timeline'
import { stagger } from '@/styles/motion'

/**
 * Storyboard 1.7 timeline (ms).
 * - Main phase (while waiting for the guess): question, then the four options.
 * - Reveal phase, counted from the answer: the hold, then the playlist, whose
 *   own times (label 0, rows from 120, typo 2400) start after the hold.
 */
export const T17 = {
  question: 120,
  options: 360,
  /** Reveal phase: the quiz leaves after the hold. */
  quizExit: interactiveTimeline.holdMs,
  label: interactiveTimeline.holdMs,
  rows: interactiveTimeline.holdMs + 120,
  typo: interactiveTimeline.holdMs + 2400,
} as const

/**
 * Interactive phase lengths (`StoryDefinition.interactive`). Storyboard 1.7: the reveal shows
 * for 6s, counted from the end of the 400ms hold after the answer, the same way the engine's
 * default reveal is the hold plus 4s.
 */
export const T17_TIMING = { revealMs: interactiveTimeline.holdMs + 6000 } as const

/** The timeline spec this story plays on, for `progressWindow` outside the player. */
export const T17_SPEC = { kind: 'interactive', ...T17_TIMING } as const

export function playlistValue(vm: ViewModel): CommandPlaylistVM | null {
  const section = vm['command-playlist']
  return section.ok && section.value.top.length >= 4 && section.value.guessOptions.length >= 2
    ? section.value
    : null
}

/** Option and answer ids: dictionary id when known, else the name. */
export const commandKey = (c: CommandVM) => (c.id === null ? `name:${c.name}` : `id:${c.id}`)

/**
 * When row `rank` (0 = #1) enters: from the bottom up, so #1 arrives last
 * (storyboard: "第一名最後到並放大").
 */
export function rowAt(rank: number, rows: number): number {
  return T17.rows + (rows - 1 - rank) * stagger.item
}

/** Bar length of a row relative to #1, 0..1. */
export const barScale = (c: CommandVM, top: CommandVM) => (top.count > 0 ? c.count / top.count : 0)

export function typoText(p: CommandPlaylistVM): string | null {
  return p.topTypo
    ? fill(act1Copy.cmdTypo.text, { typo: p.topTypo.typed, count: formatNumber(p.topTypo.count) })
    : null
}

export function rowAnnounce(c: CommandVM, rank: number): string {
  return fill(act1Copy.cmdPlaylistAnnounce.text, {
    rank: rank + 1,
    command: c.name,
    count: formatNumber(c.count),
  })
}

/** Read at the reveal: the first three only, to keep it short. */
export function revealAnnounce(p: CommandPlaylistVM): string {
  return [act1Copy.cmdPlaylistLabel.text, ...p.top.slice(0, 3).map(rowAnnounce)].join('. ')
}

/** When the story becomes current: the question (the options are a radiogroup). */
export function playlistAnnounce(vm: ViewModel): string {
  return playlistValue(vm) ? act1Copy.cmdGuessQuestion.text : ''
}
