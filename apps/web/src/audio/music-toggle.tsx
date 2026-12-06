import { flowCopy } from '@unwrapped/content/copy/flow'
import { useRouterState } from '@tanstack/react-router'
import { useEffect, useSyncExternalStore } from 'react'

import { Button } from '@/ui'

import { storyMusic } from './story-music'

function SoundGlyph({ muted }: { muted: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
      {muted ? (
        <path d="m16 9.5 5 5m0-5-5 5" />
      ) : (
        <path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" />
      )}
    </svg>
  )
}

/** The music's mute setting, kept in sync across every toggle. */
export function useMusicMuted(): boolean {
  return useSyncExternalStore(
    storyMusic.subscribe,
    () => storyMusic.isMuted(),
    () => false,
  )
}

/** The music on/off icon button (the player's chrome and the flow). */
export function MusicToggle() {
  const muted = useMusicMuted()
  return (
    <Button
      size="icon"
      variant="ghost"
      aria-label={muted ? flowCopy.musicOn.text : flowCopy.musicOff.text}
      onClick={() => storyMusic.setMuted(!muted)}
      data-music-toggle
    >
      <SoundGlyph muted={muted} />
    </Button>
  )
}

/** The events that count as a user activation (iOS needs one to start audio). */
const ACTIVATION_EVENTS = ['pointerup', 'touchend', 'keydown'] as const

/** Unlock the audio now if the page may, else on the next user activation. */
export function useAudioUnlock(): void {
  useEffect(() => {
    const unlock = () => storyMusic.unlock()
    unlock()
    for (const e of ACTIVATION_EVENTS) window.addEventListener(e, unlock, true)
    return () => {
      for (const e of ACTIVATION_EVENTS) window.removeEventListener(e, unlock, true)
    }
  }, [])
}

/** Routes before the recap: the home page and the flow (F2–F5). The quiet outro loops there. */
const AMBIENT_ROUTES: ReadonlySet<string> = new Set(['/', '/start'])

/**
 * The site's music, mounted once in the root layout so it never restarts between pages. Before
 * the recap the quiet outro loops from the first gesture on (browsers allow no sound before
 * one), paused while the tab is hidden, with a toggle in the top corner. Going on to /story it
 * keeps playing: the prologue fades it out under its silence (story-music.ts). Leaving for any
 * other page fades it out.
 */
export function SiteMusic() {
  const routeId: string | undefined = useRouterState({
    select: (s) => s.matches.at(-1)?.routeId as string | undefined,
  })
  const ambient = routeId !== undefined && AMBIENT_ROUTES.has(routeId)
  useEffect(() => {
    if (!ambient) return
    const unlock = () => {
      storyMusic.unlock()
      storyMusic.playAmbient()
    }
    unlock()
    for (const e of ACTIVATION_EVENTS) window.addEventListener(e, unlock, true)
    const onVisibility = () => storyMusic.hold(document.visibilityState === 'hidden')
    onVisibility()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      for (const e of ACTIVATION_EVENTS) window.removeEventListener(e, unlock, true)
      document.removeEventListener('visibilitychange', onVisibility)
      storyMusic.hold(false)
    }
  }, [ambient])
  // Off the pre-recap pages (and not into the stories, which take the music over): fade out.
  useEffect(() => {
    if (!ambient && routeId !== undefined && routeId !== '/story') storyMusic.stopAmbient()
  }, [ambient, routeId])
  if (!ambient) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex justify-end pt-safe-2 px-safe-3">
      <div className="pointer-events-auto">
        <MusicToggle />
      </div>
    </div>
  )
}
