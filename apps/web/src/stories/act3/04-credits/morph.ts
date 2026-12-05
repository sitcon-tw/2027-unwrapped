import { useLayoutEffect } from 'react'

import { CARD_MORPH_NAME, supportsMorph } from '@/routes/cards/morph'

/**
 * The visible universe canvas: the story page's own canvas while it still mounts one (it sits
 * above the host), else the app-wide host (C1).
 */
export function universeCanvas(doc: Document = document): HTMLCanvasElement | null {
  return (
    doc.querySelector<HTMLCanvasElement>('[data-route="story"] canvas[data-universe]') ??
    doc.querySelector<HTMLCanvasElement>('canvas[data-universe]')
  )
}

/**
 * While the credits are on screen, name the universe canvas as the morph source, so
 * `cardsNavigation()` morphs it into the first card. Only where View Transitions exist; the
 * others get the credits' own fade and a plain navigation.
 */
export function useMorphSource(active: boolean): boolean {
  const morph = supportsMorph()
  // Layout effect: the name must be gone in the same commit that unmounts the story, before
  // the view transition captures the cards page (the host canvas outlives the route).
  useLayoutEffect(() => {
    if (!active || !morph) return
    const canvas = universeCanvas()
    if (!canvas) return
    canvas.style.setProperty('view-transition-name', CARD_MORPH_NAME)
    return () => {
      canvas.style.removeProperty('view-transition-name')
    }
  }, [active, morph])
  return morph
}
