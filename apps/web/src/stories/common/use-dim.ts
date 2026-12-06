import { useEffect } from 'react'

import { type StoryUniverse, useStoryUniverse } from '@/stories/universe-context'
import type { DimRect } from '@/universe'

/** Storyboard §0.1 zones as frame fractions, for dimming the universe under text. */
export const ZONE_DIM = {
  z1: { x: 0, y: 0.12, width: 1, height: 0.13, strength: 0.6 },
  z2: { x: 0, y: 0.24, width: 1, height: 0.36, strength: 0.55 },
  z3: { x: 0, y: 0.6, width: 1, height: 0.18, strength: 0.55 },
  z4: { x: 0, y: 0.78, width: 1, height: 0.08, strength: 0.5 },
} as const satisfies Record<string, DimRect>

/**
 * How much of a zone's dim is applied. Every word on the stage already gets a quiet floor of
 * its own (`data-legible-text` on StoryStage: the mask's legibility channel), which is what
 * makes it readable. The zone dim is only a soft wash around it now, so the universe between
 * and beside the words keeps the key visual's light instead of going grey in broad bands.
 */
export const ZONE_WASH = 0.35

/**
 * While the story is active, the universe dims itself softly around its text zones (PLAN:
 * the picture under text dims itself, so no boxes are drawn on top). Cleared
 * when the story stops being active.
 */
export function useTextDim(active: boolean, rects: readonly DimRect[]): void {
  const universe: StoryUniverse | null = useStoryUniverse()
  const key = JSON.stringify(rects)
  useEffect(() => {
    if (!active || !universe) return
    const wash = (JSON.parse(key) as DimRect[]).map((r) => ({
      ...r,
      strength: (r.strength ?? 1) * ZONE_WASH,
    }))
    universe.setDimRects(wash)
    return () => universe.setDimRects([])
  }, [active, universe, key])
}
