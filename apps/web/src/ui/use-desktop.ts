import { useSyncExternalStore } from 'react'

/** Tailwind's md breakpoint: a dialog from here up, a bottom sheet below. */
const DESKTOP = '(min-width: 48rem)'

function subscribeDesktop(onChange: () => void): () => void {
  const media = window.matchMedia(DESKTOP)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

/** True from the md breakpoint up: overlays open as a centred dialog there, a bottom sheet below. */
export function useDesktop(): boolean {
  return useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia(DESKTOP).matches,
    () => false,
  )
}
