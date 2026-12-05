import { act1Copy } from '@unwrapped/content/copy/act1'
import type { CodingPlaceVM, PlaceCode, ViewModel } from '@unwrapped/model'

import { PLACE_ILLUSTRATIONS } from '@/assets/illustrations'
import { fill, formatNumber } from '@/stories/common'
import { duration } from '@/styles/motion'

type PlaceKey = keyof typeof PLACE_ILLUSTRATIONS

/** Layers of the halftone illustration, far to near (data-layer in the SVG). */
export const LAYERS = ['bg', 'subject', 'detail', 'glow'] as const
const LAYER_GAP = 300

/** Storyboard 1.8 timeline (ms). */
export const T18 = {
  label: 120,
  art: 360,
  layerGap: LAYER_GAP,
  /** Name: the illustration is complete, +200. */
  name: 360 + (LAYERS.length - 1) * LAYER_GAP + duration.enter + 200,
  /** Reason: name +300. */
  why: 360 + (LAYERS.length - 1) * LAYER_GAP + duration.enter + 500,
} as const

export const PLACE_KEYS: Record<PlaceCode, PlaceKey> = {
  FAST_FOOD_3AM: 'placeFastFood',
  DORM_BUNK: 'placeTopBunk',
  HACKATHON_FLOOR: 'placeHackathon',
  LAST_METRO: 'placeLastTrain',
  LECTURE_BACKROW: 'placeBackRow',
  LIBRARY_WINDOW: 'placeLibrary',
  AIRPORT_GATE: 'placeAirport',
  CAFE: 'placeCafe',
}

/** The VM leaves the section out below A4a's threshold ('weak-signal'): then no page. */
export function placeValue(vm: ViewModel): CodingPlaceVM | null {
  const section = vm['coding-place']
  return section.ok ? section.value : null
}

export const placeName = (p: CodingPlaceVM) => act1Copy[PLACE_KEYS[p.code]].text

export const placeIllustration = (p: CodingPlaceVM) => PLACE_ILLUSTRATIONS[PLACE_KEYS[p.code]]

export function placeWhy(p: CodingPlaceVM): string {
  const text = act1Copy[`${PLACE_KEYS[p.code]}Why`].text
  const e = p.evidence
  if (!e) return text
  if ('pct' in e) return fill(text, { pct: Math.round(e.pct) })
  if ('count' in e) return fill(text, { count: formatNumber(e.count) })
  return fill(text, { hours: Math.round(e.hours) })
}

export function placeAnnounce(vm: ViewModel): string {
  const p = placeValue(vm)
  return p ? `${act1Copy.placeLabel.text}: ${placeName(p)}. ${placeWhy(p)}` : ''
}
