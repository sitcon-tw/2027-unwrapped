import { useEffect, useRef } from 'react'

import { CHEESE, CHEESE_HOLES } from '@/assets/illustrations'
import { Reveal, useStoryTimeline } from '@/motion'
import { useIllustrationSvg } from '@/stories/common/illustration'
import { duration } from '@/styles/motion'

import { holeAt, T31, WHYS_MS } from './model'

/** Opening fraction 0..1 of hole `i` (1-based) at `ms`; reduced motion opens all at once. */
export function holeOpen(i: number, holes: number, ms: number, reduced: boolean): number {
  if (i > holes) return 0
  const start = reduced ? T31.holesFrom : holeAt(i)
  const len = reduced ? duration.crossfade : duration.exit
  return Math.min(1, Math.max(0, (ms - start) / len))
}

/**
 * The cheese (E1, inline SVG): each `data-hole` group crossfades from its closed to its open
 * dots as `progress` passes its time. Holes beyond `holes` stay closed. Bound to the engine's
 * progress only, so a paused story freezes mid-opening.
 */
export function Cheese({ holes }: { holes: number }) {
  const svg = useIllustrationSvg(CHEESE)
  const { progress, reducedMotion, spec } = useStoryTimeline()
  const box = useRef<HTMLDivElement>(null)
  const total = spec.kind === 'timed' ? spec.durationMs : WHYS_MS

  useEffect(() => {
    const root = box.current
    if (!root || !svg) return
    const groups = Array.from({ length: CHEESE_HOLES }, (_, k) => {
      const hole = root.querySelector<SVGGElement>(`[data-hole="${k + 1}"]`)
      return {
        closed: hole?.querySelector<SVGGElement>('[data-hole-state="closed"]') ?? null,
        open: hole?.querySelector<SVGGElement>('[data-hole-state="open"]') ?? null,
      }
    })
    const paint = (p: number) => {
      const ms = p * total
      groups.forEach(({ closed, open }, k) => {
        const t = holeOpen(k + 1, holes, ms, reducedMotion)
        if (closed) closed.style.opacity = String(1 - t)
        if (open) open.style.opacity = String(t)
      })
    }
    paint(progress.get())
    return progress.on('change', paint)
  }, [svg, progress, reducedMotion, holes, total])

  return (
    <Reveal at={T31.cheese} variant="hero" className="flex min-h-0 w-full flex-1 items-center justify-center">
      <div
        ref={box}
        className="aspect-27/22 h-full max-w-full *:size-full"
        data-holes={holes}
        // Generated, trusted asset (tools/halftone): decorative, aria-hidden inside.
        dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
      />
    </Reveal>
  )
}
