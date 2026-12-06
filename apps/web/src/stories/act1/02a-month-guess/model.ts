import { act1Copy } from '@unwrapped/content/copy/act1'
import type { MonthGuessVM, ViewModel } from '@unwrapped/model'

import { GUESS_REVEAL } from '@/motion'
import { fill, formatNumber } from '@/stories/common'

/**
 * 1.2 timeline (ms). Main phase: question, then the four months. Reveal phase (from the
 * answer): lock-in beat → answer marked → quiz exits cleanly → answer month and count.
 */
export const T12G = {
  question: 120,
  options: 360,
  quizExit: GUESS_REVEAL.exitAt,
  answer: GUESS_REVEAL.revealAt,
  detail: GUESS_REVEAL.revealAt + 600,
} as const

export const T12G_TIMING = { revealMs: GUESS_REVEAL.revealAt + 3600 } as const

export function guessValue(vm: ViewModel): MonthGuessVM | null {
  const section = vm['month-guess']
  return section.ok && section.value.options.length >= 2 ? section.value : null
}

export const questionText = (g: MonthGuessVM) =>
  g.unit === 'lines' ? act1Copy.monthGuessLines.text : act1Copy.monthGuessContrib.text

export const monthText = (month: number) => fill(act1Copy.monthOption.text, { month })

export const answerText = (g: MonthGuessVM) => fill(act1Copy.monthAnswer.text, { month: g.peak })

/** "11 月寫了 23,736 行" / "11 月有 210 次貢獻". */
export function peakText(g: MonthGuessVM): string {
  const n = formatNumber(g.months[g.peak - 1] ?? 0)
  return g.unit === 'lines'
    ? fill(act1Copy.curvePeakLines.text, { month: g.peak, lines: n })
    : fill(act1Copy.curvePeakContrib.text, { month: g.peak, count: n })
}

export function guessAnnounce(vm: ViewModel): string {
  const g = guessValue(vm)
  return g ? questionText(g) : ''
}
