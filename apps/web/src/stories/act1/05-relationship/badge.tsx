import { m, useTransform } from 'motion/react'
import type { ReactNode } from 'react'

import { useLocalProgress, useStoryTimeline } from '@/motion'
import { duration, scale, spring, springEase } from '@/styles/motion'

const calm = springEase(spring.calm)

/**
 * A badge settling on spring.calm from scale.heroFrom: a hero, but not a
 * celebration, so no overshoot. Reduced motion: an opacity crossfade.
 */
export function CalmBadge({
  at,
  className,
  children,
}: {
  at: number
  className?: string
  children: ReactNode
}) {
  const { reducedMotion } = useStoryTimeline()
  const t = useLocalProgress(at, reducedMotion ? duration.crossfade : duration.enterHero)
  const opacity = useTransform(t, (v) => (reducedMotion ? v : Math.min(1, calm(v))))
  const s = useTransform(t, (v) =>
    reducedMotion ? 1 : scale.heroFrom + (1 - scale.heroFrom) * calm(v),
  )
  return (
    <m.div className={className} style={{ opacity, scale: s }}>
      {children}
    </m.div>
  )
}
