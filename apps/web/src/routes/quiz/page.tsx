// Page pieces shared by the quiz steps: one page slides in from the travel direction and
// leaves as one (duration.exit, ease.exit, towards where it came from going back), and its
// elements enter at their storyboard times. Under reduced motion MotionConfig drops the
// transforms and only opacity crossfades.

import { m, type Transition } from 'motion/react'
import type { ReactNode } from 'react'

import { duration, ease, offset, seconds } from '@/styles/motion'
import { cn } from '@/ui'

export type Direction = 1 | -1

const exitTransition: Transition = { duration: seconds(duration.exit), ease: [...ease.exit] }

/** A whole quiz page. Key it by step; the parent AnimatePresence passes `custom` = direction. */
export function QuizPage({
  dir,
  className,
  children,
  label,
}: {
  dir: Direction
  className?: string
  children: ReactNode
  /** data-step, for tests and e2e. */
  label: string
}) {
  return (
    <m.section
      data-step={label}
      className={cn('flex flex-1 flex-col', className)}
      initial={{ opacity: 1 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -2 * offset.exitY * dir, transition: exitTransition }}
    >
      {children}
    </m.section>
  )
}

/** One element entering `at` ms after its page appears, from the travel direction. */
export function In({
  at,
  dir,
  className,
  as = 'div',
  children,
  ...data
}: {
  at: number
  dir: Direction
  className?: string
  /** A list item keeps a list's structure valid. */
  as?: 'div' | 'li'
  children: ReactNode
} & { [key: `data-${string}`]: string | number }) {
  const Tag = as === 'li' ? m.li : m.div
  return (
    <Tag
      {...data}
      className={className}
      initial={{ opacity: 0, x: offset.enterY * dir }}
      animate={{
        opacity: 1,
        x: 0,
        transition: {
          delay: seconds(at),
          duration: seconds(duration.enter),
          ease: [...ease.enter],
        },
      }}
    >
      {children}
    </Tag>
  )
}
