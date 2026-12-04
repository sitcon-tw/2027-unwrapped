import type { UniverseScene } from '@unwrapped/model'
import { useEffect, useMemo, useRef, useState } from 'react'

import type { StoryUniverse } from '@/stories/universe-context'
import { createUniverseRenderer, type HalftoneUniverse } from '@/universe'

/**
 * The full-page universe behind /story: one canvas for the whole visit
 * (never remounted), created on mount with the first scene, following
 * reduced motion. Returns the renderer for the player and the narrow handle
 * stories get through StoryUniverseProvider.
 */
export function useStoryUniverseCanvas(firstScene: UniverseScene | null, reducedMotion: boolean) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [renderer, setRenderer] = useState<HalftoneUniverse | null>(null)
  const first = useRef(firstScene)
  const reduced = useRef(reducedMotion)

  useEffect(() => {
    const canvas = canvasRef.current
    const scene = first.current
    if (!canvas || !scene) return
    let created: HalftoneUniverse
    try {
      created = createUniverseRenderer(canvas, { scene, reducedMotion: reduced.current })
    } catch (error) {
      // No universe is a degraded page, not a broken one.
      console.error('[story] universe unavailable', error)
      return
    }
    setRenderer(created)
    return () => {
      created.dispose()
      setRenderer(null)
    }
  }, [])

  useEffect(() => {
    reduced.current = reducedMotion
    renderer?.setReducedMotion(reducedMotion)
  }, [renderer, reducedMotion])

  const handle = useMemo<StoryUniverse | null>(() => {
    if (!renderer) return null
    return {
      setLitRatio: (ratio) => renderer.setLitRatio(ratio),
      setDimRects: (rects) => renderer.setDimRects(rects),
      setScene: (scene, opts) => renderer.setScene(scene, opts),
      bodyScreenRect: (body) => {
        const rect = renderer.bodyScreenRect(body)
        const box = canvasRef.current?.getBoundingClientRect()
        if (!rect || !box) return null
        return { ...rect, x: rect.x + box.left, y: rect.y + box.top }
      },
    }
  }, [renderer])

  return { canvasRef, renderer, handle }
}
