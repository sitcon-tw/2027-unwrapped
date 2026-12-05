// Shared pieces of the entry-flow pages: the page frame, timed enters, step dots and the
// universe scene hook. Foreground motion follows motion-grammar §0.3/§7: elements rise in by
// offset.enterY over duration.enter with ease.enter at their storyboard time; a page leaves as
// one, duration.exit with ease.exit. Under reduced motion MotionConfig drops the transforms
// and only opacity crossfades.

import type { UniverseScene } from '@unwrapped/model'
import { AnimatePresence, m, type Transition } from 'motion/react'
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'

import { cn } from '@/ui'
import { duration, ease, exitY, offset, scale, seconds } from '@/styles/motion'
import { useUniverse } from '@/universe/host'

/** Enter of one element `at` ms after its page appears. */
function enterTransition(at: number, hero: boolean): Transition {
  return {
    delay: seconds(at),
    duration: seconds(hero ? duration.enterHero : duration.enter),
    ease: [...ease.enter],
  }
}

const exitTransition: Transition = { duration: seconds(duration.exit), ease: [...ease.exit] }

export interface EnterProps {
  /** Storyboard enter time in ms. */
  at: number
  /** Hero element: scale.heroFrom + opacity over duration.enterHero. */
  hero?: boolean
  className?: string
  /** Element to render: a list item or section keeps the document structure valid. */
  as?: 'div' | 'li' | 'section'
  children: ReactNode
}

const TAGS = { div: m.div, li: m.li, section: m.section } as const

/** One foreground element entering at its storyboard time and leaving with the page. */
export function Enter({ at, hero = false, className, as = 'div', children }: EnterProps) {
  const Tag = TAGS[as]
  return (
    <Tag
      className={className}
      initial={hero ? { opacity: 0, scale: scale.heroFrom } : { opacity: 0, y: offset.enterY }}
      animate={{ opacity: 1, y: 0, scale: 1, transition: enterTransition(at, hero) }}
      exit={{ opacity: 0, y: exitY(1), transition: exitTransition }}
    >
      {children}
    </Tag>
  )
}

/**
 * Full-height page column: safe-area padding, 8% side margins on phones, a readable width on
 * desktop. `route` is the `data-route` the e2e and smoke tests look for.
 */
export function FlowFrame({
  route,
  className,
  children,
}: {
  route: string
  className?: string
  children: ReactNode
}) {
  return (
    <main
      data-route={route}
      className={cn(
        'relative mx-auto flex min-h-dvh w-full max-w-md flex-col pt-safe-6 px-safe-7 pb-safe-6',
        className,
      )}
    >
      {children}
    </main>
  )
}

/**
 * Leave a page as one (all foreground exits together), then run `after` once Motion reports the
 * exit finished. Render `{visible && children}` inside the returned Presence.
 */
export function usePageExit() {
  const [visible, setVisible] = useState(true)
  const after = useRef<(() => void) | null>(null)
  const leave = useCallback((then: () => void) => {
    after.current = then
    setVisible(false)
  }, [])
  const Presence = useCallback(
    ({ children }: { children: ReactNode }) => (
      <AnimatePresence
        onExitComplete={() => {
          const run = after.current
          after.current = null
          run?.()
        }}
      >
        {children}
      </AnimatePresence>
    ),
    [],
  )
  return { visible, leave, Presence }
}

/** Three dots, the `n`-th lit: only three steps, said without words (storyboard F2–F4). */
export function StepDots({ current }: { current: 1 | 2 | 3 }) {
  return (
    <div className="flex items-center gap-2" aria-hidden="true">
      {[1, 2, 3].map((i) => (
        <span
          key={i}
          className={cn('size-2 rounded-full', i === current ? 'bg-cream' : 'bg-cream-line')}
        />
      ))}
    </div>
  )
}

/**
 * Tween the shared universe to `scene` whenever its identity changes (duration.scene between
 * flow pages, motion-grammar §9). Memoize the scene.
 */
export function useFlowScene(scene: UniverseScene, durationMs: number = duration.scene): void {
  const universe = useUniverse()
  const { setScene } = universe
  useEffect(() => {
    setScene(scene, { duration: durationMs })
  }, [setScene, scene, durationMs])
}
