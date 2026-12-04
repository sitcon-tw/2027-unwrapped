import { type RefObject, useEffect } from 'react'

import './morph.css'

/**
 * View-transition name shared by the last story's universe canvas and the first card on
 * /cards. The story side sets it on its canvas and navigates with `cardsNavigation()`.
 */
export const CARD_MORPH_NAME = 'unwrapped-universe'

/** True where the browser can run the morph (View Transitions API). */
export function supportsMorph(): boolean {
  return typeof document !== 'undefined' && 'startViewTransition' in document
}

/**
 * Navigate options for "last story -> cards". With View Transitions the universe morphs into
 * the first card; without, it is a plain navigation.
 */
export function cardsNavigation(): { to: '/cards'; viewTransition: boolean } {
  return { to: '/cards', viewTransition: supportsMorph() }
}

/** Names `ref` as the morph target while `active` (the first card on arrival). */
export function useMorphTarget(ref: RefObject<HTMLElement | null>, active: boolean): void {
  useEffect(() => {
    const el = ref.current
    if (!el || !active) return
    el.style.setProperty('view-transition-name', CARD_MORPH_NAME)
    return () => {
      el.style.removeProperty('view-transition-name')
    }
  }, [ref, active])
}
