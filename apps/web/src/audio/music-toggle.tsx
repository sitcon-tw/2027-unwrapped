import { flowCopy } from '@unwrapped/content/copy/flow'
import { useRouterState } from '@tanstack/react-router'
import { useEffect, useSyncExternalStore } from 'react'

import { Button } from '@/ui'

import { storyMusic, TRACK } from './story-music'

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

/**
 * Whether the music is silent: muted, or not unlocked yet (no gesture so far, so the browser
 * plays nothing). Kept in sync across every toggle.
 */
export function useMusicSilent(): boolean {
  return useSyncExternalStore(
    storyMusic.subscribe,
    () => storyMusic.isMuted() || !storyMusic.isUnlocked(),
    () => true,
  )
}

/**
 * The music on/off icon button (the player's chrome and the flow). It shows what is heard: before
 * the first gesture it reads "off", and a tap on it turns the music on (that tap unlocks the
 * audio) rather than muting a track no one could hear yet.
 */
export function MusicToggle() {
  const silent = useMusicSilent()
  return (
    <Button
      size="icon"
      variant="ghost"
      aria-label={silent ? flowCopy.musicOn.text : flowCopy.musicOff.text}
      onClick={() => {
        if (silent) {
          storyMusic.unlock()
          storyMusic.setMuted(false)
        } else {
          storyMusic.setMuted(true)
        }
      }}
      data-music-toggle
    >
      <SoundGlyph muted={silent} />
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
/** Routes after the recap: the cards. The band plays on there from the stories. */
const BAND_ROUTES: ReadonlySet<string> = new Set(['/cards'])
/** The stories: the player runs the music itself. */
const STORY_ROUTE = '/story'

/**
 * The site's music, mounted once in the root layout so it never restarts between pages. Before
 * the recap the quiet outro loops from the first gesture on (browsers allow no sound before
 * one); on the cards the band plays on from the stories without a break (from the drop if the
 * page is opened on its own). Both pause while the tab is hidden, with a toggle in the top
 * corner. Going on to /story the music keeps playing: the prologue fades the quiet loop out under
 * its silence (story-music.ts). Back home, the band fades into the quiet loop. Leaving for any
 * other page fades it out.
 */
export function SiteMusic() {
  const routeId: string | undefined = useRouterState({
    select: (s) => s.matches.at(-1)?.routeId as string | undefined,
  })
  const mode =
    routeId === undefined
      ? null
      : AMBIENT_ROUTES.has(routeId)
        ? 'ambient'
        : BAND_ROUTES.has(routeId)
          ? 'band'
          : null
  useEffect(() => {
    if (mode === null) return
    const unlock = () => {
      storyMusic.unlock()
      if (mode === 'ambient') storyMusic.playAmbient()
      else storyMusic.ensurePlaying(TRACK.dropS)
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
  }, [mode])
  // Off the music's pages (and not into the stories, which take the music over): fade out.
  useEffect(() => {
    if (mode === null && routeId !== undefined && routeId !== STORY_ROUTE) storyMusic.stop()
  }, [mode, routeId])
  if (mode === null) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex justify-end pt-safe-2 px-safe-3">
      {/* On an ink disc: flow pages scroll under it, and text must not run into the glyph. */}
      <div className="pointer-events-auto rounded-full bg-ink/85" data-floating-control>
        <MusicToggle />
      </div>
    </div>
  )
}
