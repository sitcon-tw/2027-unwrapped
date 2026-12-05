import { type ElementType, useLayoutEffect, useRef, useState } from 'react'

import { cn } from '@/ui'

/**
 * Headline sizes, largest first: one step is one font-size token. Static
 * strings so Tailwind sees every class. Every one balances its lines
 * (text-wrap: balance), so a big headline breaks into even lines.
 */
export const HEADLINE_SIZES = [
  'text-7xl',
  'text-6xl',
  'text-5xl',
  'text-4xl',
  'text-3xl',
  'text-2xl',
] as const
export type HeadlineSize = (typeof HEADLINE_SIZES)[number]

const SIZE_CLASS: Record<HeadlineSize, string> = {
  'text-7xl': 'text-7xl text-balance',
  'text-6xl': 'text-6xl text-balance',
  'text-5xl': 'text-5xl text-balance',
  'text-4xl': 'text-4xl text-balance',
  'text-3xl': 'text-3xl text-balance',
  'text-2xl': 'text-2xl text-balance',
}

/** A last line this short (in graphemes) is an orphan. */
export const ORPHAN_MAX = 2

const graphemes = new Intl.Segmenter('zh-Hant-TW', { granularity: 'grapheme' })

/**
 * Lines of an element's text as grapheme counts, from the browser's own
 * layout (one Range per grapheme, grouped by line top). Empty without layout.
 */
export function lineLengths(el: Element): number[] {
  const lines: { top: number; count: number }[] = []
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent ?? ''
    for (const { segment, index } of graphemes.segment(text)) {
      if (/^\s+$/.test(segment)) continue
      const range = document.createRange()
      range.setStart(node, index)
      range.setEnd(node, index + segment.length)
      const rect = range.getBoundingClientRect()
      if (rect.width === 0 && rect.height === 0) continue
      const line = lines.find((l) => Math.abs(l.top - rect.top) < rect.height / 2)
      if (line) line.count += 1
      else lines.push({ top: rect.top, count: 1 })
    }
  }
  return lines.sort((a, b) => a.top - b.top).map((l) => l.count)
}

/** True when the text wraps and its last line holds ORPHAN_MAX graphemes or fewer. */
export function hasOrphan(el: Element): boolean {
  const lines = lineLengths(el)
  return lines.length > 1 && (lines.at(-1) ?? 0) <= ORPHAN_MAX
}

export interface HeadlineProps {
  children: string
  /** Preferred size; one token smaller if an orphan remains at this width. */
  size: HeadlineSize
  /** Static extra classes (weight, colour). */
  className?: string
  as?: ElementType
}

/**
 * A story headline that never leaves one or two characters alone on its last
 * line: lines are balanced, and if a short tail still remains at the current
 * width, the size steps down one token (re-checked on resize).
 */
export function Headline({ children, size, className, as: Tag = 'p' }: HeadlineProps) {
  const ref = useRef<HTMLElement>(null)
  const [stepped, setStepped] = useState(false)
  const base = HEADLINE_SIZES.indexOf(size)
  const current = HEADLINE_SIZES[Math.min(base + (stepped ? 1 : 0), HEADLINE_SIZES.length - 1)]!

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    // Checked at the preferred size; a step, once taken, holds until the width changes.
    const check = () => setStepped((was) => was || hasOrphan(el))
    const observer = new ResizeObserver(() => {
      // Back to the preferred size, then check again once it has laid out.
      setStepped(false)
      requestAnimationFrame(check)
    })
    observer.observe(el.parentElement ?? el)
    check()
    return () => observer.disconnect()
  }, [children, size])

  return (
    <Tag
      ref={ref}
      className={cn(SIZE_CLASS[current], className)}
      data-headline
      data-stepped={stepped || undefined}
    >
      {children}
    </Tag>
  )
}
