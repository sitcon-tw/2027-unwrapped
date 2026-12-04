import { cubicBezier, type MotionValue, useTransform } from 'motion/react'

import type { Phase } from '@/stories/engine/timeline'
import {
  duration,
  ease,
  exitY,
  offset,
  scale,
  spring,
  springEase,
} from '@/styles/motion'

import { useLocalProgress, useStoryTimeline } from './timeline-context'

const easeEnter = cubicBezier(...ease.enter)
const easeExit = cubicBezier(...ease.exit)
const easeCelebrate = springEase(spring.celebrate)

/**
 * - `rise`: offset.enterY → 0 with opacity (text, list items).
 * - `hero`: scale.heroFrom → 1 with opacity (the page's hero element).
 * - `celebrate`: scale.celebrateFrom → 1 on spring.celebrate (identity reveals only).
 */
export type EnterVariant = 'rise' | 'hero' | 'celebrate'

export interface EnterExitOptions {
  /** Enter start, ms into the phase. */
  at: number
  /** Enter length in ms; defaults by variant (enter / enterHero). */
  length?: number
  variant?: EnterVariant
  /** Exit start in ms (same phase), for elements that leave before the page does. */
  exitAt?: number
  phase?: Phase
  /** Override the player's direction (-1 enters from above). */
  direction?: 1 | -1
}

export interface EnterExitStyle {
  opacity: MotionValue<number>
  y: MotionValue<number>
  scale: MotionValue<number>
}

/** No exit: a window that never opens. */
const NEVER = Number.POSITIVE_INFINITY

/**
 * Opacity / y / scale for an element entering (and optionally exiting),
 * derived from the story's progress. Under reduced motion every change is an
 * opacity crossfade of `duration.crossfade` and nothing moves.
 */
export function useEnterExit({
  at,
  length,
  variant = 'rise',
  exitAt,
  phase = 'main',
  direction,
}: EnterExitOptions): EnterExitStyle {
  const timeline = useStoryTimeline()
  const reduced = timeline.reducedMotion
  const dir = direction ?? timeline.direction
  const enterLen = reduced
    ? duration.crossfade
    : (length ?? (variant === 'rise' ? duration.enter : duration.enterHero))
  const exitLen = reduced ? duration.crossfade : duration.exit

  const enterT = useLocalProgress(at, enterLen, phase)
  const exitT = useLocalProgress(exitAt ?? NEVER, exitLen, phase)

  // Computed values track the MotionValues they read on the first run, so
  // every computation reads both inputs before branching.
  const opacity = useTransform(() => {
    const e = enterT.get()
    const x = exitT.get()
    return reduced ? e * (1 - x) : easeEnter(e) * (1 - easeExit(x))
  })
  const y = useTransform(() => {
    const e = enterT.get()
    const x = exitT.get()
    if (reduced) return 0
    const enterY = variant === 'rise' ? (1 - easeEnter(e)) * offset.enterY * dir : 0
    return enterY + easeExit(x) * exitY(dir)
  })
  const scaleValue = useTransform(() => {
    const t = enterT.get()
    if (reduced || variant === 'rise') return 1
    const from = variant === 'celebrate' ? scale.celebrateFrom : scale.heroFrom
    const eased = variant === 'celebrate' ? easeCelebrate(t) : easeEnter(t)
    return from + (1 - from) * eased
  })
  return { opacity, y, scale: scaleValue }
}
