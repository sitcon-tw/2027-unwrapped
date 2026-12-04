import { m } from 'motion/react'
import type { ReactNode } from 'react'

import { timing } from '@/styles/motion'

import { type EnterExitOptions, useEnterExit } from './use-enter-exit'

export interface RevealProps extends Partial<EnterExitOptions> {
  children: ReactNode
  className?: string
  /** Render a span (inline content) instead of a div. */
  inline?: boolean
}

/**
 * General enter / exit container bound to the story's progress. Enters at
 * `at` ms (default `timing.firstEnter`, the earliest a page may start, §7.3);
 * leaves at `exitAt` if given. The whole-page exit belongs to the player.
 */
export function Reveal({
  children,
  className,
  inline = false,
  at = timing.firstEnter,
  ...options
}: RevealProps) {
  const style = useEnterExit({ at, ...options })
  const Tag = inline ? m.span : m.div
  return (
    <Tag className={className} style={{ opacity: style.opacity, y: style.y, scale: style.scale }}>
      {children}
    </Tag>
  )
}
