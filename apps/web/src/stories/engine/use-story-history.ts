import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'

const KEY = 'unwrappedStoryPlayer'

function ours(state: unknown): boolean {
  return typeof state === 'object' && state !== null && KEY in state
}

/**
 * Opening the player pushes one history entry, so the browser back button
 * and the iOS edge-swipe close the stories instead of leaving the site.
 * Returns `requestClose`: every in-player close goes through it, popping our
 * entry first so history stays balanced.
 */
export function useStoryHistory(onClose: () => void): () => void {
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })
  const pushed = useRef(false)
  const closed = useRef(false)

  const finish = useCallback(() => {
    if (closed.current) return
    closed.current = true
    onCloseRef.current()
  }, [])

  // A layout effect: the entry exists by the time the player is on screen (it opens in a
  // transition, whose passive effects can run after a first paint; a back press in between
  // would leave the page).
  useLayoutEffect(() => {
    // Refs survive StrictMode's effect replay, so this pushes exactly once.
    if (!pushed.current) {
      pushed.current = true
      window.history.pushState({ ...(window.history.state as object | null), [KEY]: true }, '')
    }
    const onPop = (e: PopStateEvent) => {
      if (!ours(e.state)) finish()
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [finish])

  return useCallback(() => {
    if (closed.current) return
    if (ours(window.history.state)) window.history.back()
    else finish()
  }, [finish])
}
