import { Children, isValidElement, type ReactNode } from 'react'

import { stagger as staggerToken, timing } from '@/styles/motion'

import { Reveal } from './reveal'
import type { EnterExitOptions } from './use-enter-exit'

export interface StaggerProps extends Partial<Omit<EnterExitOptions, 'at'>> {
  children: ReactNode
  /** First child's enter start in ms. */
  at?: number
  /** Gap between children in ms; defaults to `stagger.item`. */
  step?: number
  /** Last child first. */
  reverse?: boolean
  className?: string
  /** Class for each child's wrapper. */
  itemClassName?: string
  inline?: boolean
}

/**
 * Enters its children one after another: child i starts at `at + i·step`.
 * Each child gets its own Reveal wrapper, so the order is fixed by position
 * and the timing stays bound to the story's progress.
 */
export function Stagger({
  children,
  at = timing.firstEnter,
  step = staggerToken.item,
  reverse = false,
  className,
  itemClassName,
  inline = false,
  ...options
}: StaggerProps) {
  const items = Children.toArray(children)
  const n = items.length
  const Wrapper = inline ? 'span' : 'div'
  return (
    <Wrapper className={className}>
      {items.map((child, i) => (
        <Reveal
          key={isValidElement(child) && child.key !== null ? child.key : i}
          at={at + (reverse ? n - 1 - i : i) * step}
          className={itemClassName}
          inline={inline}
          {...options}
        >
          {child}
        </Reveal>
      ))}
    </Wrapper>
  )
}
