import { useLayoutEffect, useRef, useState } from 'react'

import { cn } from '@/ui'

/**
 * Wordmark sizes, largest first, with their font size in rem (theme.css). Static strings so
 * Tailwind sees every class.
 */
export const WORDMARK_SIZES = [
  { cls: 'text-6xl', rem: 5.5 },
  { cls: 'text-5xl', rem: 4 },
  { cls: 'text-4xl', rem: 3 },
  { cls: 'text-3xl', rem: 2.25 },
] as const

const SIZE_CLASS = WORDMARK_SIZES.map((s) => s.cls)

/**
 * The largest size whose text fits `available`, given the text's width `measured` at size
 * `at` (index into WORDMARK_SIZES). Text width scales with font size (letter spacing is in em),
 * so one measurement is enough. Falls back to the smallest size.
 */
export function fitSize(measured: number, at: number, available: number): number {
  const rem = WORDMARK_SIZES[at]!.rem
  const i = WORDMARK_SIZES.findIndex((s) => (measured * s.rem) / rem <= available)
  return i < 0 ? WORDMARK_SIZES.length - 1 : i
}

/**
 * F1's wordmark (V1-2): one word that must never be clipped or scroll the page sideways. It
 * steps down the type scale until it fits its column, and back up when the column grows
 * (rotation, desktop). Watched with a ResizeObserver on both the column and the word, so a
 * late web font re-fits too.
 */
export function Wordmark({ children }: { children: string }) {
  const ref = useRef<HTMLHeadingElement>(null)
  const [size, setSize] = useState(0)

  useLayoutEffect(() => {
    const el = ref.current
    const column = el?.parentElement
    if (!el || !column) return
    const fit = () => {
      // Layout width, not the on-screen box: the hero enter scales the word (0.96 -> 1), and a
      // fit measured mid-enter picked a size that overflowed once it landed (and differed with
      // the moment of measuring; P3 shell hand-over).
      const measured = el.offsetWidth
      if (measured <= 0) return
      setSize((at) => fitSize(measured, at, column.clientWidth))
    }
    fit()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(fit)
    observer.observe(column)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <h1
      ref={ref}
      data-wordmark={WORDMARK_SIZES[size]!.cls}
      className={cn(
        SIZE_CLASS[size],
        'w-max font-black tracking-tight whitespace-nowrap text-cream',
      )}
    >
      {children}
    </h1>
  )
}
