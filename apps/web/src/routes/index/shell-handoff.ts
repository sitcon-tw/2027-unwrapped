// The page's side of the home shell (shell.tsx, P3). The shell paints the home view before the
// app's JavaScript has loaded and plays its enters in CSS. When the page mounts, it mounts under
// the shell, transparent, and plays its own enters (Motion) from the start; the shell stays on
// top, its pointer events passing through to the page's buttons. Once the page's enters have
// landed both show the same still frame, and in one animation frame the page appears and the
// shell goes. A tap before then hands over at once.

import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { duration } from '@/styles/motion'

import { HOME_ENTERS } from './home-view'

/** Element id of the pre-rendered shell in index.html. */
export const SHELL_ID = 'home-shell'

/** When the page's last enter lands, from its mount (ms). The wordmark is the hero. */
export const HOME_ENTERS_END_MS = Math.max(
  ...HOME_ENTERS.map((at, i) => at + (i === 0 ? duration.enterHero : duration.enter)),
)

/** A frame of slack: Motion commits an enter's last value on the frame after it ends. */
const SETTLE_MS = 50

function shellElement(): HTMLElement | null {
  return typeof document === 'undefined' ? null : document.getElementById(SHELL_ID)
}

/** The shell outside the home page (another route, or the page has gone): just remove it. */
export function dropHomeShell(): void {
  shellElement()?.remove()
  document.documentElement.removeAttribute('data-no-shell')
}

/**
 * Off the home route the shell has no business on screen. The head script in index.html hides it
 * before the first paint; this is the same decision made again by the bundle, so a page whose
 * inline script did not run (a CSP without its hash, say) never keeps the home shell on top of
 * another route.
 */
export function dropHomeShellOffHome(): void {
  const here = location.pathname.replace(/\/+$/, '')
  const home = import.meta.env.BASE_URL.replace(/\/+$/, '')
  if (here !== home || document.documentElement.hasAttribute('data-no-shell')) dropHomeShell()
}

/**
 * For the home page: `waiting` while the shell is still on top (render the page transparent
 * meanwhile), and `handOver()` to show the page now (before it reacts to a tap).
 */
export function useShellHandoff(): { waiting: boolean; handOver: () => void } {
  const [waiting, setWaiting] = useState(() => shellElement() !== null)
  const done = useRef(!waiting)

  const handOver = useCallback(() => {
    if (done.current) return
    done.current = true
    // The page appears and the shell goes in the same frame.
    flushSync(() => setWaiting(false))
    dropHomeShell()
  }, [])

  useLayoutEffect(() => {
    if (done.current) {
      // Remounted after the shell went (StrictMode's second mount): show the page.
      setWaiting(false)
      return
    }
    let frame = 0
    const timer = window.setTimeout(() => {
      frame = requestAnimationFrame(handOver)
    }, HOME_ENTERS_END_MS + SETTLE_MS)
    return () => {
      window.clearTimeout(timer)
      cancelAnimationFrame(frame)
      // Leaving the page before the hand-over: the shell must not outlive it.
      if (!done.current) {
        done.current = true
        dropHomeShell()
      }
    }
  }, [handOver])

  return { waiting, handOver }
}
