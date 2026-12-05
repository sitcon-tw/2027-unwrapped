import { m } from 'motion/react'
import { type ReactNode, type RefObject, useEffect, useState } from 'react'

import { type ScreenRect, useStoryUniverse } from '@/stories/universe-context'

/**
 * Where your planet (planet 0) sits in the stage's own box, once this story's
 * scene has landed; null without a universe (lab freeze, tests) or before the
 * first measure. Measured only while active, like every universe read.
 */
export function usePlanetRect(
  stage: RefObject<HTMLDivElement | null>,
  active: boolean,
  index = 0,
): ScreenRect | null {
  const universe = useStoryUniverse()
  const [rect, setRect] = useState<ScreenRect | null>(null)
  useEffect(() => {
    if (!active || !universe) return
    const measure = () => {
      const box = stage.current?.getBoundingClientRect()
      const r = universe.bodyScreenRect({ kind: 'planet', index })
      if (!box || !r) return
      setRect({ ...r, x: r.x - box.left, y: r.y - box.top })
    }
    // The player sets the scene in its own effect, after ours: measure next frame.
    const raf = requestAnimationFrame(measure)
    window.addEventListener('resize', measure)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', measure)
    }
  }, [active, universe, stage, index])
  return rect
}

/**
 * A square overlay, 80% of the stage wide, centred on your planet (`rect`),
 * or where the planet would be when there is no universe to pin to. `children` draw in a 1000×1000 SVG
 * user space whose centre is the planet.
 */
export function PlanetOverlay({
  rect,
  label,
  children,
}: {
  rect: ScreenRect | null
  label?: string
  children: ReactNode
}) {
  const svg = (
    <svg
      viewBox="-500 -500 1000 1000"
      className="size-full overflow-visible"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {children}
    </svg>
  )
  if (!rect) {
    return (
      <div className="pointer-events-none absolute top-62/100 left-60/100 aspect-square w-4/5 -translate-1/2">
        {svg}
      </div>
    )
  }
  return (
    <m.div
      className="pointer-events-none absolute top-0 left-0 aspect-square w-4/5 -translate-1/2"
      style={{ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }}
      data-anchored
    >
      {svg}
    </m.div>
  )
}
