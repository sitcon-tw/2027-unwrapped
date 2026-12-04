import { m, type MotionValue } from 'motion/react'

import { cn } from '@/ui'
import { progressBar, seconds } from '@/styles/motion'

import { actBgClass } from './act-colors'
import type { StoryItem } from './playlist'

export interface ProgressBarProps {
  segments: readonly StoryItem[]
  /**
   * Segment being played; segments before it are full. During an act card it
   * is the segment of the first story the card introduces, shown empty.
   */
  current: number
  /** Fill of the current segment, 0..1. */
  fill: MotionValue<number>
  /**
   * The current story has waited `interactiveTimeline.breatheAfterMs` for an
   * answer: its segment breathes (§10). Before that it holds still.
   */
  breathing: boolean
  reducedMotion: boolean
}

function Segment({
  item,
  scaleX,
  breathing,
  reducedMotion,
}: {
  item: StoryItem
  scaleX: number | MotionValue<number>
  breathing: boolean
  reducedMotion: boolean
}) {
  const bg = actBgClass[item.act]
  const breathe = breathing && !reducedMotion
  return (
    <m.div
      className="relative h-full flex-1 overflow-hidden rounded-full"
      data-segment={item.segment}
      animate={
        breathe
          ? { opacity: [progressBar.breatheMax, progressBar.breatheMin, progressBar.breatheMax] }
          : { opacity: breathing ? progressBar.reducedOpacity : 1 }
      }
      transition={
        breathe
          ? { duration: seconds(progressBar.breathePeriod), repeat: Infinity, ease: 'easeInOut' }
          : { duration: 0 }
      }
    >
      <div className={cn('absolute inset-0 opacity-20', bg)} />
      <m.div className={cn('absolute inset-0 origin-left', bg)} style={{ scaleX }} />
    </m.div>
  )
}

/**
 * One segment per story, coloured by act (motion-grammar §8, §10), filled
 * with scaleX from the left. Act cards take no segment.
 */
export function ProgressBar({
  segments,
  current,
  fill,
  breathing,
  reducedMotion,
}: ProgressBarProps) {
  return (
    <div className="flex h-1 w-full gap-0.5" aria-hidden="true" data-progress-bar>
      {segments.map((item) => (
        <Segment
          key={item.key}
          item={item}
          scaleX={item.segment < current ? 1 : item.segment === current ? fill : 0}
          breathing={breathing && item.segment === current}
          reducedMotion={reducedMotion}
        />
      ))}
    </div>
  )
}
