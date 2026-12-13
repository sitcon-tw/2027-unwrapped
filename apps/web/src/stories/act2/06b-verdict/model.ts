import { act3Copy } from '@unwrapped/content/copy/act3'
import { memoryCopy } from '@unwrapped/content/copy/memory'
import type { AgentVerdictVM, SelectionsSlice, ViewModel } from '@unwrapped/model'

import { fill, formatNumber } from '@/stories/common'
import { safeText } from '@/stories/common/untrusted-text'
import { duration, spring, springSettleMs } from '@/styles/motion'

/**
 * Who speaks: the coding agent at the end of its own stories, or the web AI at the end of the
 * memory stories. One story each, same page; only the words around the verdicts differ.
 */
export type VerdictSource = 'agent' | 'memory'

/** Where each source keeps the pick (card C for the agent, the Chat card for the web AI). */
export const PICK_KEY = {
  agent: 'verdictIndex',
  memory: 'memoryVerdictIndex',
} as const satisfies Record<VerdictSource, keyof SelectionsSlice>

/**
 * Storyboard 3.2 timeline (ms). The story's own interactive main phase is `T32_TIMING.introMs`
 * long, so the lead-in plays at the storyboard's pace: the answers line holds in the stage's
 * centre from 120 to 2400 (long enough to read), the listen line takes its place there, then at
 * `dock` it moves up into Z1 (`dockLen`, ease.move) to make room for the source, the verdicts and
 * the hint at 5500. The reveal phase is counted from the pick.
 */
export const T32 = {
  answers: 120,
  listen: 2400,
  dock: 3600,
  dockLen: 640,
  from: 4100,
  verdicts: 4300,
  hint: 5500,
  /** Reveal phase: the pick settles in the centre on spring.calm, the rest leave at once. */
  settle: springSettleMs(spring.calm),
} as const

/**
 * Interactive phase lengths (`StoryDefinition.interactive`). The main phase runs until the hint,
 * which enters at 5500, has finished entering; a main phase of exactly 5500 would make the hint
 * appear at once instead of rising in.
 */
export const T32_TIMING = { introMs: T32.hint + duration.enter } as const

/** Verdicts as display text: the quote marks add 2, so 40 keeps `verdictQuote` within 42. */
export const VERDICT_MAX = act3Copy.verdictQuote.max - 2

export interface Verdicts {
  source: VerdictSource
  /** Display-safe verdicts, index = the source's index (what the pick key in selections holds). */
  items: { index: number; text: string }[]
  agentName: string | null
  /** Agent only: how many answers it gave (the lead-in line); null for the web AI. */
  answers: AgentVerdictVM['answers']
}

function rawVerdicts(
  vm: ViewModel,
  source: VerdictSource,
): { verdicts: string[]; name: string | null; answers: Verdicts['answers'] } | null {
  if (source === 'memory') {
    const s = vm['memory-verdict']
    return s.ok ? { verdicts: s.value.verdicts, name: s.value.aiName, answers: null } : null
  }
  const s = vm['agent-verdict']
  if (!s.ok || s.value.mode !== 'agent') return null
  return { verdicts: s.value.verdicts, name: s.value.agentName, answers: s.value.answers }
}

export function verdictsValue(vm: ViewModel, source: VerdictSource = 'agent'): Verdicts | null {
  const raw = rawVerdicts(vm, source)
  if (!raw) return null
  const items = raw.verdicts
    .slice(0, 3)
    .map((text, index) => ({ index, text: safeText(text, VERDICT_MAX) }))
    .filter((v) => v.text.length > 0)
  if (items.length === 0) return null
  return {
    source,
    items,
    agentName: raw.name ? safeText(raw.name, 16) : null,
    answers: raw.answers,
  }
}

export const quote = (text: string) => fill(act3Copy.verdictQuote.text, { verdict: text })

/**
 * The first lead-in line: the agent's answer count, or for the web AI that it is done
 * remembering (it counted nothing). Null when there is nothing to say.
 */
export function answersText(v: Verdicts): string | null {
  if (v.source === 'memory') {
    return v.agentName ? fill(memoryCopy.verdictLead.text, { ai: v.agentName }) : null
  }
  return v.answers
    ? fill(act3Copy.verdictAnswers.text, { count: formatNumber(v.answers.count) })
    : null
}

export function fromText(v: Verdicts): string | null {
  return v.agentName ? fill(act3Copy.verdictFrom.text, { agent: v.agentName }) : null
}

/** Read when the story becomes current: who speaks, then each verdict. */
export function verdictAnnounce(vm: ViewModel, source: VerdictSource = 'agent'): string {
  const v = verdictsValue(vm, source)
  if (!v) return ''
  return [fromText(v), ...v.items.map((i) => quote(i.text)), act3Copy.verdictPick.text]
    .filter(Boolean)
    .join(' ')
}
