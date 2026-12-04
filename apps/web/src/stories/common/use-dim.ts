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
 * While the story is active, the universe dims itself under its text (PLAN:
 * the picture under text dims itself, so no boxes are drawn on top). Cleared
 * when the story stops being active.
 */
export function useTextDim(active: boolean, rects: readonly DimRect[]): void {
  const universe: StoryUniverse | null = useStoryUniverse()
  const key = JSON.stringify(rects)
  useEffect(() => {
    if (!active || !universe) return
    universe.setDimRects(JSON.parse(key) as DimRect[])
    return () => universe.setDimRects([])
  }, [active, universe, key])
}
