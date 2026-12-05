import { act1Copy } from '@unwrapped/content/copy/act1'
import type { RelationshipCode, RelationshipVM, ViewModel } from '@unwrapped/model'

import { RELATION_BADGES } from '@/assets/illustrations'
import { fill } from '@/stories/common'
import { duration } from '@/styles/motion'

type BadgeKey = keyof typeof RELATION_BADGES
type WhyKey = `${BadgeKey}Why`

/** Storyboard 1.5 timeline (ms): the reason follows 400ms after the badge settles. */
export const T15 = {
  label: 120,
  badge: 600,
  why: 600 + duration.enterHero + 400,
} as const

/** Each type's name copy key (also the badge key) and evidence sentence key. */
export const RELATION_KEYS: Record<RelationshipCode, { name: BadgeKey; why: WhyKey }> = {
  SINGLE: { name: 'relationSingle', why: 'relationSingleWhy' },
  STEADY: { name: 'relationSteady', why: 'relationSteadyWhy' },
  TRIANGLE: { name: 'relationTriangle', why: 'relationTriangleWhy' },
  LONG_DISTANCE: { name: 'relationLongDistance', why: 'relationLongDistanceWhy' },
  ON_AND_OFF: { name: 'relationLingering', why: 'relationLingeringWhy' },
  COMPLICATED: { name: 'relationComplicated', why: 'relationComplicatedWhy' },
}

export function relationValue(vm: ViewModel): RelationshipVM | null {
  const section = vm['relationship-status']
  return section.ok ? section.value : null
}

export const relationName = (r: RelationshipVM) => act1Copy[RELATION_KEYS[r.code].name].text

export const relationBadge = (r: RelationshipVM) => RELATION_BADGES[RELATION_KEYS[r.code].name]

/** The one-line reason. COMPLICATED cites reverts only (G1 decision 2). */
export function relationWhy(r: RelationshipVM): string {
  const text = act1Copy[RELATION_KEYS[r.code].why].text
  const e = r.evidence
  switch (e.kind) {
    case 'top-repo-share':
      return fill(text, { pct: Math.round(e.pct) })
    case 'reverts':
      return fill(text, { revert: e.revert })
    default:
      return fill(text, { count: e.count })
  }
}

export function relationAnnounce(vm: ViewModel): string {
  const r = relationValue(vm)
  if (!r) return ''
  return `${act1Copy.relationLabel.text}: ${relationName(r)}. ${relationWhy(r)}`
}
