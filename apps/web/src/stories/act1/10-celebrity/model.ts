import { act1Copy } from '@unwrapped/content/copy/act1'
import type { CelebrityMatch, CelebrityMatchVM, CelebrityReason, ViewModel } from '@unwrapped/model'

import { percent } from '@/stories/common'
import { duration, stagger } from '@/styles/motion'

type Act1Key = keyof typeof act1Copy

/** Storyboard 1.10 timeline (ms). Cards flip #3, #2, then #1. */
export const T110 = {
  label: 120,
  backs: 360,
  flip3: 1500,
  flip2: 1500 + stagger.card,
  flip1: 1500 + 2 * stagger.card,
  disclaimer: 6000,
} as const

/** #1's front shows at the middle of its flip, then springs up (spring.celebrate). */
export const CELEBRATE_AT = T110.flip1 + duration.flip / 2

export const REASON_KEYS: Record<CelebrityReason['feature'], { high: Act1Key; low: Act1Key }> = {
  night: { high: 'reasonNightHigh', low: 'reasonNightLow' },
  burst: { high: 'reasonBurstHigh', low: 'reasonBurstLow' },
  volume: { high: 'reasonVolumeHigh', low: 'reasonVolumeLow' },
  iterate: { high: 'reasonReviseHigh', low: 'reasonReviseLow' },
  breadth: { high: 'reasonBreadthHigh', low: 'reasonBreadthLow' },
  // collab runs solo (1) -> collaborative (5); the copy is phrased from "solo" (as on card A).
  collab: { high: 'reasonSoloLow', low: 'reasonSoloHigh' },
}

/** commit < 30 (six features unreliable): the VM leaves the section out. */
export function celebrityValue(vm: ViewModel): CelebrityMatchVM | null {
  const section = vm['celebrity-match']
  return section.ok && section.value.matches.length >= 1 ? section.value : null
}

/** Up to three matches, best first. */
export const topMatches = (c: CelebrityMatchVM) => c.matches.slice(0, 3)

/**
 * The two reasons B3 picked: features known for the celebrity whose
 * contribution is positive. Nothing else is ever a reason.
 */
export function reasonTexts(m: CelebrityMatch): string[] {
  return m.reasons
    .filter((r) => r.contribution > 0)
    .slice(0, 2)
    .map((r) => act1Copy[REASON_KEYS[r.feature][r.direction]].text)
}

/** Discipline and era, straight from the VM. Never country, region, or life dates. */
export const metaText = (m: CelebrityMatch) => `${m.discipline} · ${m.era}`

export const similarityText = (m: CelebrityMatch) => `${percent(m.similarity)}%`

export function celebrityAnnounce(vm: ViewModel): string {
  const c = celebrityValue(vm)
  const top = c?.matches[0]
  if (!top) return ''
  return [
    `${act1Copy.celebLabel.text}: ${top.name}`,
    `${act1Copy.celebSimilarity.text} ${similarityText(top)}`,
    ...reasonTexts(top),
  ].join(', ')
}
