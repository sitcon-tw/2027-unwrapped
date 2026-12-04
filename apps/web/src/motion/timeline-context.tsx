import type { Direction } from '@unwrapped/model'
import { type MotionValue, useTransform } from 'motion/react'
import { createContext, type ReactNode, useContext, useMemo } from 'react'

import { type Phase, progressWindow, type TimelineSpec } from '@/stories/engine/timeline'

/**
 * What every motion primitive binds to: the engine's `progress` for the
 * current story and how milliseconds map onto it. The player provides one per
 * story; nothing in here keeps real time, so pausing `progress` freezes every
 * primitive on the same frame.
 */
export interface StoryTimeline {
  progress: MotionValue<number>
  spec: TimelineSpec
  direction: Direction
  reducedMotion: boolean
}

const StoryTimelineContext = createContext<StoryTimeline | null>(null)

export function StoryTimelineProvider({
  progress,
  spec,
  direction,
  reducedMotion,
  children,
}: StoryTimeline & { children: ReactNode }) {
  const value = useMemo(
    () => ({ progress, spec, direction, reducedMotion }),
    [progress, spec, direction, reducedMotion],
  )
  return <StoryTimelineContext.Provider value={value}>{children}</StoryTimelineContext.Provider>
}

export function useStoryTimeline(): StoryTimeline {
  const timeline = useContext(StoryTimelineContext)
  if (!timeline) {
    throw new Error('Motion primitives need a <StoryTimelineProvider> (StoryPlayer provides one)')
  }
  return timeline
}

/**
 * Local 0..1 progress for `lenMs` starting `startMs` into a phase of the
 * story; clamped, linear. Primitives apply their easing on top. A start of
 * `Infinity` never opens (stays 0).
 */
export function useLocalProgress(
  startMs: number,
  lenMs: number,
  phase: Phase = 'main',
): MotionValue<number> {
  const { progress, spec } = useStoryTimeline()
  const never = !Number.isFinite(startMs)
  const [from, to] = never ? [1, 1] : progressWindow(spec, startMs, lenMs, phase)
  return useTransform(progress, (p) => {
    if (never) return 0
    if (to <= from) return p >= to ? 1 : 0
    return Math.min(Math.max((p - from) / (to - from), 0), 1)
  })
}
