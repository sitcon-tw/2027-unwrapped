import { cubicBezier, m, useTransform } from 'motion/react'

import { countUpDuration, ease, timing } from '@/styles/motion'

import { useLocalProgress, useStoryTimeline } from './timeline-context'

const easeCount = cubicBezier(...ease.count)
const thousands = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 0 })

/** When a CountUp starting at `at` settles, and when its label may enter (+120ms, §4). */
export function countUpEnds(value: number, at: number = timing.firstEnter) {
  const settle = at + countUpDuration(value)
  return { settle, label: settle + timing.labelAfterSettle }
}

export interface CountUpProps {
  /** Final value; counted as an integer (percentages count only their integer part). */
  value: number
  /** Start in ms. */
  at?: number
  phase?: 'main' | 'reveal'
  className?: string
  format?: (n: number) => string
}

/**
 * Counts 0 → value over `countUpDuration(value)` (0.8–1.5s) on `ease.count`,
 * bound to the story's progress. Tabular figures and zh-TW thousands
 * separators. Reduced motion shows the final value at once. Screen readers
 * hear only the final value.
 */
export function CountUp({
  value,
  at = timing.firstEnter,
  phase,
  className,
  format = (n) => thousands.format(n),
}: CountUpProps) {
  const { reducedMotion } = useStoryTimeline()
  const target = Math.trunc(value)
  const t = useLocalProgress(at, countUpDuration(target), phase)
  const text = useTransform(t, (p) =>
    format(reducedMotion ? target : Math.round(target * easeCount(p))),
  )
  return (
    <span className={className}>
      <span className="sr-only">{format(target)}</span>
      <m.span aria-hidden="true" className="tabular-nums">
        {text}
      </m.span>
    </span>
  )
}
