import { type ReactNode, useLayoutEffect, useRef } from 'react'

import { cn } from '@/ui'

/** Scales tried in order; the last is the smallest the text may get (11 px floor aside). */
const FITS = [1, 0.95, 0.9, 0.85, 0.8, 0.75, 0.7, 0.65, 0.6] as const

export interface FitColumnProps {
  /** Places the column on the stage (position and height). */
  className: string
  /** Layout of the content (gaps). */
  innerClassName?: string
  children: ReactNode
  /** Marks the column as the page's hero (tests, evidence). */
  'data-hero'?: boolean
}

/**
 * A fixed-height column for text of unknown length (what an AI wrote). Content taller than the
 * column is set smaller, as a whole, until it fits: centred content would otherwise grow over the
 * kicker above it. Whatever still does not fit at the smallest scale runs on downwards, never up.
 * The scale is `--story-fit`, read by `story-type` (theme.css).
 */
export function FitColumn({
  className,
  innerClassName,
  children,
  'data-hero': hero,
}: FitColumnProps) {
  const outer = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = outer.current
    const content = inner.current
    if (!box || !content) return
    const fit = () => {
      for (const scale of FITS) {
        content.style.setProperty('--story-fit', String(scale))
        // Layout sizes: the enter animations' transforms do not count.
        if (content.offsetHeight <= box.clientHeight) break
      }
    }
    fit()
    // Only the column is observed, so setting the scale never calls back into this.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit)
    observer?.observe(box)
    // The web font may wrap differently from the fallback measured first.
    document.fonts?.addEventListener('loadingdone', fit)
    return () => {
      observer?.disconnect()
      document.fonts?.removeEventListener('loadingdone', fit)
    }
  }, [children])
  return (
    <div
      ref={outer}
      className={cn('flex flex-col justify-center-safe', className)}
      data-hero={hero}
    >
      <div
        ref={inner}
        className={cn('flex shrink-0 flex-col story-type', innerClassName)}
        data-fit-column
      >
        {children}
      </div>
    </div>
  )
}
