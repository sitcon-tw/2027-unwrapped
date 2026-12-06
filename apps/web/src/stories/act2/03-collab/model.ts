import { act2Copy } from '@unwrapped/content/copy/act2'
import type { CollabCode, CollabStylesVM, ViewModel } from '@unwrapped/model'

import { collabText } from '@/cards/templates/labels'
import { fill, formatNumber, momentVars, percent } from '@/stories/common'

import { spoken } from '../common'

export const COLLAB_MS = 8000

/** Storyboard 2.3 timeline (ms). */
export const T23 = { label: 120, pct: 360, arcs: 360, arcDraw: 1200, legend: 2400 } as const

const LINE_KEYS = {
  OUTSOURCE: 'collabOutsourceLine',
  SUPERVISOR: 'collabSuperviseLine',
  PAIR: 'collabPairLine',
  APPRENTICE: 'collabApprenticeLine',
  FIREFIGHTER: 'collabFirefightLine',
  PLANNER: 'collabPlanLine',
  RUBBER_DUCK: 'collabRubberDuckLine',
} as const satisfies Record<CollabCode, keyof typeof act2Copy>

export function collabValue(vm: ViewModel): CollabStylesVM | null {
  const s = vm['collab-styles']
  return s.ok && vm.meta.has.agent ? s.value : null
}

/** "監工型" */
export function typeName(code: CollabCode): string {
  return fill(act2Copy.collabTypeSuffix.text, { type: collabText(code) })
}

export function typeLine(code: CollabCode): string {
  return act2Copy[LINE_KEYS[code]].text
}

/** Gap between arcs, as a fraction of the turn. */
const GAP = 0.012

export interface CollabArc {
  code: CollabCode
  share: number
  from: number
  to: number
  top: boolean
}

/** One arc per style present, arc length = share; the top style first, from 12 o'clock. */
export function collabArcs(c: CollabStylesVM): CollabArc[] {
  const total = c.distribution.reduce((s, d) => s + d.share, 0) || 1
  const arcs: CollabArc[] = []
  let at = 0
  for (const d of c.distribution) {
    const len = d.share / total
    arcs.push({
      code: d.code,
      share: d.share,
      from: at + GAP / 2,
      to: Math.max(at + GAP / 2 + 0.002, at + len - GAP / 2),
      top: d.code === c.top.code,
    })
    at += len
  }
  return arcs
}

/** Minimum gap between legend labels, in turns, so small neighbouring arcs never stack names. */
export const LABEL_GAP = 0.075

/** Where each non-top arc's name sits (turns): its arc's middle, pushed on past the previous label. */
export function legendTurns(arcs: readonly CollabArc[]): number[] {
  const out: number[] = []
  let last = Number.NEGATIVE_INFINITY
  for (const a of arcs) {
    const t = Math.max((a.from + a.to) / 2, last + LABEL_GAP)
    out.push(t)
    last = t
  }
  return out
}

export function collabAnnounce(vm: ViewModel): string {
  const c = collabValue(vm)
  if (!c) return ''
  return spoken(
    fill(act2Copy.collabAnnounce.text, { pct: percent(c.top.share), type: collabText(c.top.code) }),
    typeLine(c.top.code),
  )
}

/** "3 小時 42 分" / "18 分鐘". */
export function durationText(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  return hours > 0
    ? fill(act2Copy.durationHours.text, { hours, minutes: minutes % 60 })
    : fill(act2Copy.durationMinutes.text, { minutes })
}

/** The typical session of the top style, as two lines; null when the string has none. */
export function exampleLines(c: CollabStylesVM): [string, string] | null {
  const e = c.example
  if (!e) return null
  const vars = {
    duration: durationText(e.minutes),
    messages: formatNumber(e.messages),
    interrupts: formatNumber(e.interrupts),
  }
  return [
    fill(act2Copy.collabExample.text, momentVars(e.start)),
    fill(
      e.interrupts > 0 ? act2Copy.collabExampleStats.text : act2Copy.collabExampleCalm.text,
      vars,
    ),
  ]
}
