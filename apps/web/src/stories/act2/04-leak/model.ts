import { act2Copy } from '@unwrapped/content/copy/act2'
import type { LeakLevelCode, MostlyHarmlessVM, ViewModel } from '@unwrapped/model'

import { LEAK_STAMPS } from '@/assets/illustrations'
import { leakLevelText, leakTypeLabel } from '@/cards/templates/labels'
import { fill, formatNumber } from '@/stories/common'
import { stagger } from '@/styles/motion'

import { spoken } from '../common'

export const LEAK_MS = 8000

/** Storyboard 2.4 timeline (ms). */
export const T24 = { label: 120, total: 360, stamp: 3200, link: 4000 } as const

/** Receipt detail lines shown at most (storyboard: up to 5). */
export const MAX_TYPE_ROWS = 5

/**
 * The last cell of the receipt: how to rotate a leaked key. OWASP's Secrets
 * Management Cheat Sheet covers rotation and revocation for any provider.
 */
export const ROTATE_URL =
  'https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html'

export function leakValue(vm: ViewModel): MostlyHarmlessVM | null {
  const s = vm['mostly-harmless']
  // Without agent data act 2 is the single 2.0 page (the section still feeds the Leak card).
  return s.ok && vm.meta.has.agent ? s.value : null
}

/** The level on the stamp: Harmless when nothing (or only example keys) was found. */
export function stampLevel(l: MostlyHarmlessVM): LeakLevelCode {
  return l.total === 0 || l.onlyExampleKeys ? 'MOSTLY_HARMLESS' : l.maxLevel
}

const STAMP_KEYS = {
  MOSTLY_HARMLESS: 'leakLevelHarmless',
  MILD: 'leakLevelCareful',
  DANGEROUS: 'leakLevelDanger',
  DONT_PANIC: 'leakLevelRotate',
} as const satisfies Record<LeakLevelCode, keyof typeof LEAK_STAMPS>

export function stampIllustration(level: LeakLevelCode) {
  return LEAK_STAMPS[STAMP_KEYS[level]]
}

export function stampText(l: MostlyHarmlessVM): string {
  return leakLevelText(stampLevel(l))
}

/** Sources and details are shown only when something was found. */
export function hasFindings(l: MostlyHarmlessVM): boolean {
  return l.total > 0 && !l.onlyExampleKeys
}

export function typeRows(l: MostlyHarmlessVM): { label: string; count: number }[] {
  if (!hasFindings(l)) return []
  return l.byType
    .slice(0, MAX_TYPE_ROWS)
    .map((t) => ({ label: leakTypeLabel(t.code), count: t.count }))
}

/**
 * "Safe, but we saw your effort": only when every key found was an official
 * example key (V1-4). The stamp is then always Harmless, so the line can never
 * sit next to a rotate-now stamp. Real findings plus an example key get no line.
 */
export function exampleLine(l: MostlyHarmlessVM): string | null {
  return l.onlyExampleKeys ? act2Copy.leakExampleOnly.text : null
}

/** Receipt timings: sources after the total settles, then detail lines one by one. */
export function leakTimes(settle: number) {
  const sources = settle + 120
  const types = sources + 2 * stagger.line
  return { sources, types }
}

export function leakAnnounce(vm: ViewModel): string {
  const l = leakValue(vm)
  if (!l) return ''
  const head = hasFindings(l)
    ? fill(act2Copy.leakAnnounce.text, {
        total: formatNumber(l.total),
        pasted: formatNumber(l.bySource.pasted),
        read: formatNumber(l.bySource.agentRead),
      })
    : act2Copy.leakZero.text
  const example = exampleLine(l)
  return spoken(head, stampText(l), example)
}

/** "最危險的一把：AWS key，3 月，你親手貼的"; null without findings. */
export function worstText(l: MostlyHarmlessVM): string | null {
  const w = l.worst
  if (!w) return null
  const source =
    w.source === 'pasted'
      ? act2Copy.leakPasted.text
      : w.source === 'agentRead'
        ? act2Copy.leakRead.text
        : act2Copy.leakShell.text
  return fill(act2Copy.leakWorst.text, { type: leakTypeLabel(w.type), month: w.month, source })
}
