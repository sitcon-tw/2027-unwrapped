import { act3Copy } from '@unwrapped/content/copy/act3'
import type { AgentVerdictVM, ViewModel } from '@unwrapped/model'

import { fill, formatNumber } from '@/stories/common'
import { spring, springSettleMs } from '@/styles/motion'

import { safeText } from '../common/text'

/**
 * Storyboard 3.2 timeline (ms). The engine's interactive main phase is
 * `interactiveTimeline.introMs` (2s) long and anything later lands at its end, so the
 * storyboard's 4.4s lead-in is compressed into it in the same order: answers line, the
 * listen line in its place, the source, the verdicts, the hint. The reveal phase is counted
 * from the pick.
 */
export const T32 = {
  answers: 120,
  listen: 1000,
  from: 1300,
  verdicts: 1400,
  hint: 1850,
  /** Reveal phase: the pick settles in the centre on spring.calm, the rest leave at once. */
  settle: springSettleMs(spring.calm),
} as const

/** Verdicts as display text: the quote marks add 2, so 40 keeps `verdictQuote` within 42. */
export const VERDICT_MAX = act3Copy.verdictQuote.max - 2

export interface Verdicts {
  /** Display-safe verdicts, index = the payload's index (what selections.verdictIndex holds). */
  items: { index: number; text: string }[]
  agentName: string | null
  answers: AgentVerdictVM['answers']
}

export function verdictsValue(vm: ViewModel): Verdicts | null {
  const s = vm['agent-verdict']
  if (!s.ok || s.value.mode !== 'agent') return null
  const items = s.value.verdicts
    .slice(0, 3)
    .map((raw, index) => ({ index, text: safeText(raw, VERDICT_MAX) }))
    .filter((v) => v.text.length > 0)
  if (items.length === 0) return null
  return {
    items,
    agentName: s.value.agentName ? safeText(s.value.agentName, 16) : null,
    answers: s.value.answers,
  }
}

export const quote = (text: string) => fill(act3Copy.verdictQuote.text, { verdict: text })

export function answersText(v: Verdicts): string | null {
  return v.answers
    ? fill(act3Copy.verdictAnswers.text, { count: formatNumber(v.answers.count) })
    : null
}

export function fromText(v: Verdicts): string | null {
  return v.agentName ? fill(act3Copy.verdictFrom.text, { agent: v.agentName }) : null
}

/** Read when the story becomes current: who speaks, then each verdict. */
export function verdictAnnounce(vm: ViewModel): string {
  const v = verdictsValue(vm)
  if (!v) return ''
  return [fromText(v), ...v.items.map((i) => quote(i.text)), act3Copy.verdictPick.text]
    .filter(Boolean)
    .join(' ')
}
