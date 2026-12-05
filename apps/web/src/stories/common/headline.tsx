import { type ElementType, Fragment, useLayoutEffect, useMemo, useRef, useState } from 'react'

import { cn } from '@/ui'

import { phraseParts } from './phrase-breaks'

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

/** Container inline size from an observer entry (content box, CSS pixels). */
function inlineSize(entry: ResizeObserverEntry): number {
  const box = entry.contentBoxSize?.[0]
  return box ? box.inlineSize : entry.contentRect.width
}

/** The same content-box width, read directly (for the width before the first entry). */
function contentWidth(el: Element): number {
  const cs = getComputedStyle(el)
  return el.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0)
}

/** Rounding and sub-pixel jitter are not a resize. */
const sameWidth = (a: number, b: number): boolean => Math.abs(a - b) <= 1

/**
 * A story headline that never leaves one or two characters alone on its last line: lines are
 * balanced, a `<wbr>` after CJK punctuation keeps it breakable under keep-all in WebKit
 * (phrase-breaks.ts), and if a short tail still remains, the size steps down one token.
 *
 * Stable by construction: only the container's inline size (width) is watched, never its
 * height, so a container whose height follows the headline cannot feed the step back into
 * itself. And with hysteresis: a step taken at width W holds for every width <= W; only a wider
 * container goes back to the preferred size and checks again.
 */
export function Headline({ children, size, className, as: Tag = 'p' }: HeadlineProps) {
  const ref = useRef<HTMLElement>(null)
  // The step belongs to this text at this size: new text or a new size starts unstepped.
  const key = `${size}|${children}`
  const [steppedFor, setSteppedFor] = useState<string | null>(null)
  const stepped = steppedFor === key
  const base = HEADLINE_SIZES.indexOf(size)
  const current = HEADLINE_SIZES[Math.min(base + (stepped ? 1 : 0), HEADLINE_SIZES.length - 1)]!
  const parts = useMemo(() => phraseParts(children), [children])

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const container = el.parentElement ?? el
    let width = contentWidth(container)
    /** Width the step was taken at; null while at the preferred size. */
    let stepWidth: number | null = null
    let frame = 0
    // Only ever measured at the preferred size.
    const check = () => {
      if (stepWidth === null && hasOrphan(el)) {
        stepWidth = width
        setSteppedFor(key)
      }
    }
    const observer = new ResizeObserver((entries) => {
      const entry = entries.at(-1)
      if (!entry) return
      const next = inlineSize(entry)
      if (sameWidth(next, width)) return // height only: never a reason to re-check
      width = next
      if (stepWidth !== null && width <= stepWidth + 1) return // stay down until it grows
      // Wider than where we stepped (or never stepped): back to preferred, check once laid out.
      // Both happen in the next frame, outside the observer callback, so no loop.
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (stepWidth !== null) {
          stepWidth = null
          setSteppedFor(null)
          frame = requestAnimationFrame(check)
        } else check()
      })
    })
    observer.observe(container)
    if (el.hasAttribute('data-stepped')) {
      // Back to text that was stepped before: measure it again at the preferred size.
      setSteppedFor(null)
      frame = requestAnimationFrame(check)
    } else check()
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [key])

  return (
    <Tag
      ref={ref}
      className={cn(SIZE_CLASS[current], className)}
      data-headline
      data-stepped={stepped || undefined}
    >
      {parts.map((part, i) => (
        <Fragment key={i}>
          {i > 0 ? <wbr /> : null}
          {part}
        </Fragment>
      ))}
    </Tag>
  )
}
