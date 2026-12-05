import { cubicBezier, m, useTransform } from 'motion/react'
import type { ReactNode } from 'react'

import { useEnterExit, useLocalProgress, useStoryTimeline } from '@/motion'
import { duration, ease } from '@/styles/motion'

const easeEnter = cubicBezier(...ease.enter)

/** An SVG path drawn by pathLength over `length` ms from `at`; a crossfade under reduced motion. */
export function DrawnPath({
  d,
  at,
  length,
  className,
  strokeWidth,
  phase,
  dash,
}: {
  d: string
  at: number
  length: number
  className: string
  strokeWidth: number
  phase?: 'main' | 'reveal'
  /** Dashed line (e.g. a second model's orbit). */
  dash?: string
}) {
  const { reducedMotion } = useStoryTimeline()
  const t = useLocalProgress(at, reducedMotion ? duration.crossfade : length, phase)
  const pathLength = useTransform(t, (v) => (reducedMotion || dash ? 1 : easeEnter(v)))
  const opacity = useTransform(t, (v) => (reducedMotion || dash ? v : v > 0 ? 1 : 0))
  return (
    <m.path
      d={d}
      className={className}
      strokeWidth={strokeWidth}
      strokeDasharray={dash}
      strokeLinecap="round"
      fill="none"
      style={{ pathLength, opacity }}
    />
  )
}

/** An SVG group entering like text (rise + fade). */
export function Fade({
  at,
  children,
  phase,
  variant,
}: {
  at: number
  children: ReactNode
  phase?: 'main' | 'reveal'
  variant?: 'rise' | 'hero'
}) {
  const s = useEnterExit({ at, phase, variant })
  return <m.g style={{ opacity: s.opacity, y: s.y, scale: s.scale }}>{children}</m.g>
}

/** Point on a circle of radius r at `turn` (0 = 12 o'clock, clockwise), SVG y down. */
export function polar(r: number, turn: number): [number, number] {
  const a = turn * 2 * Math.PI
  return [r * Math.sin(a), -r * Math.cos(a)]
}

/** Arc path on radius r from turn a to turn b (clockwise). */
export function arcPath(r: number, a: number, b: number): string {
  const [x0, y0] = polar(r, a)
  const [x1, y1] = polar(r, b)
  const large = b - a > 0.5 ? 1 : 0
  const f = (n: number) => n.toFixed(1)
  return `M${f(x0)} ${f(y0)}A${r} ${r} 0 ${large} 1 ${f(x1)} ${f(y1)}`
}
