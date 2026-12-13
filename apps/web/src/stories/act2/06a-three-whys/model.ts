import { act3Copy } from '@unwrapped/content/copy/act3'
import type { ThreeWhysVM, UniverseScene, ViewModel } from '@unwrapped/model'

import { CHEESE_HOLES } from '@/assets/illustrations'
import { fill, formatNumber, percent } from '@/stories/common'

import { act2Scene } from '../common/scene'

export const WHYS_MS = 12_000

/** Storyboard 3.1 timeline (ms): three beats of about 3.6s, then the C-card row. */
export const T31 = {
  cheese: 120,
  questions: 240,
  beat1: 1200,
  beat2: 4800,
  beat3: 8400,
  row: 10_800,
  /** Holes open one by one from the first beat, 40ms apart. */
  holesFrom: 1200,
  holeGap: 40,
} as const

/** When each beat enters and leaves Z3. */
export const BEAT_AT = [T31.beat1, T31.beat2, T31.beat3] as const
/** The third beat leaves when the row of three numbers arrives, so no sentence shows twice (V1-8). */
export const BEAT_EXIT = [T31.beat2, T31.beat3, T31.row] as const

/**
 * The camera looks up by this much (world units), so your planet drops below the cheese
 * (V1-8): the cheese keeps the hero zone to itself and reads as cheese, not as a ring.
 */
export const PLANET_DROP = 2.6

/**
 * The three whys' universe: act 2's sky, dim, with your planet shifted down out of the hero
 * zone. The black hole stays for act 3 (it first appears on X3).
 */
export function threeWhysScene(vm: ViewModel): UniverseScene {
  const scene = act2Scene(vm, { orbits: 1, litRatio: 0.4, nebula: 0.5 })
  const { center } = scene.camera
  return {
    ...scene,
    camera: { ...scene.camera, center: { x: center.x, y: center.y + PLANET_DROP } },
  }
}

/**
 * Dimming under 3.1 (frame fractions): the usual text zones, plus a full-strength rect
 * behind the cheese so the halftone does not show through its holes.
 */
export const CHEESE_DIM = { x: 0.06, y: 0.26, width: 0.88, height: 0.32, strength: 1 } as const

export function whysValue(vm: ViewModel): ThreeWhysVM | null {
  const s = vm['three-whys']
  return s.ok ? s.value : null
}

/** Holes in the cheese: one per "why", at most 42 (storyboard §E #7, unexplained). */
export function holeCount(w: ThreeWhysVM): number {
  return Math.min(Math.max(0, w.why.count), CHEESE_HOLES)
}

/** When hole `i` (1-based) opens. */
export function holeAt(i: number): number {
  return T31.holesFrom + (i - 1) * T31.holeGap
}

export const whyPercent = (w: ThreeWhysVM) => percent(w.why.share)

/** The three beats: theme question, number, unit and label. Zero is shown too. */
export function beats(w: ThreeWhysVM) {
  return [
    {
      key: 'know',
      question: act3Copy.whyKnow.text,
      value: whyPercent(w),
      percent: true,
      unit: null,
      label: act3Copy.whyAskLabel.text,
    },
    {
      key: 'trust',
      question: act3Copy.whyTrust.text,
      value: w.confirms,
      percent: false,
      unit: act3Copy.timesUnit.text,
      label: act3Copy.whyDoubtLabel.text,
    },
    {
      key: 'choose',
      question: act3Copy.whyChoose.text,
      value: w.overrides,
      percent: false,
      unit: act3Copy.timesUnit.text,
      label: act3Copy.whyOverrideLabel.text,
    },
  ] as const
}

/** "6%" or "23 次": a beat's number as text. */
export function beatNumber(b: ReturnType<typeof beats>[number]): string {
  return b.percent ? `${b.value}%` : `${formatNumber(b.value)} ${b.unit ?? ''}`.trim()
}

export function whysAnnounce(vm: ViewModel): string {
  const w = whysValue(vm)
  if (!w) return ''
  return fill(act3Copy.whyAnnounce.text, {
    questions: formatNumber(w.questions),
    pct: whyPercent(w),
    doubt: formatNumber(w.confirms),
    override: formatNumber(w.overrides),
  })
}
