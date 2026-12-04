import { domAnimation, LazyMotion } from 'motion/react'
import type { ReactNode } from 'react'

/**
 * App-wide Motion features. `domAnimation` (animations, variants, exit,
 * hover/tap/focus) ships in the main bundle. `strict` makes a stray
 * `motion.*` import an error: use `m.*` everywhere.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      {children}
    </LazyMotion>
  )
}

const loadDomMax = () => import('./dom-max').then((module) => module.default)

/**
 * Wrap the few subtrees that need drag, pan or layout animations (stories,
 * card morph). The extra `domMax` features load as a separate chunk the
 * first time one of these mounts.
 */
export function DomMaxBoundary({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={loadDomMax} strict>
      {children}
    </LazyMotion>
  )
}
