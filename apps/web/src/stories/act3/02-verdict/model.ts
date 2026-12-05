import { act3Copy } from '@unwrapped/content/copy/act3'
import type { AgentVerdictVM, ViewModel } from '@unwrapped/model'

import { fill, formatNumber } from '@/stories/common'
import { duration, spring, springSettleMs } from '@/styles/motion'

import { safeText } from '../common/text'

/**
 * Storyboard 3.2 timeline (ms). The story's own interactive main phase is `T32_TIMING.introMs`
 * long, so the lead-in plays at the storyboard's pace: the answers line holds from 120 to 2400
 * (long enough to read), then the listen line, the source, the verdicts and the hint at 4400.
 * The reveal phase is counted from the pick.
 */
export const T32 = {
  answers: 120,
  listen: 2400,
  from: 3000,
  verdicts: 3200,
  hint: 4400,
  /** Reveal phase: the pick settles in the centre on spring.calm, the rest leave at once. */
  settle: springSettleMs(spring.calm),
} as const

/**
 * Interactive phase lengths (`StoryDefinition.interactive`). The main phase runs until the hint,
 * which enters at 4400, has finished entering; a main phase of exactly 4400 would make the hint
 * appear at once instead of rising in.
 */
export const T32_TIMING = { introMs: T32.hint + duration.enter } as const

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
