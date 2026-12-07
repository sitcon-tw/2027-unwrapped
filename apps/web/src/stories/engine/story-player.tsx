import { cardsCopy } from '@unwrapped/content/copy/cards'
import { flowCopy } from '@unwrapped/content/copy/flow'
import type {
  CardSpec,
  Direction,
  StoryDefinition,
  StoryServices,
  UniverseRenderer,
  ViewModel,
} from '@unwrapped/model'
import {
  AnimatePresence,
  m,
  type MotionValue,
  motionValue,
  useIsPresent,
  useMotionValue,
  usePresence,
} from 'motion/react'
import {
  type ReactNode,
  startTransition,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { createPortal } from 'react-dom'

import { track } from '@/analytics'
import { useReducedMotion } from '@/app'
import { MusicToggle, useAudioUnlock } from '@/audio/music-toggle'
import { storyMusic, TRACK } from '@/audio/story-music'
import { shareNow } from '@/cards/compositor'
import { StoryTimelineProvider } from '@/motion'
import { exitY, transition, universe as universeTiming } from '@/styles/motion'
import { Button, Checkbox, CloseIcon, cn } from '@/ui'

import { ActCard, actAnnouncement } from './act-card'
import { StoryClock, type PauseReason } from './clock'
import { isTextEntry } from './gestures'
import { MUSIC_TRIM_TOLERANCE_S, MUSIC_TRIM_UNTIL_S, musicCue } from './music-cue'
import {
  buildPlaylist,
  nextActIndex,
  nextIndex,
  type PlayerItem,
  prevActIndex,
  prevIndex,
  sceneSource,
  storyItems,
  timelineOf,
} from './playlist'
import { ProgressBar } from './progress-bar'
import { StoryBoundary } from './story-boundary'
import {
  type LiveShareFrame,
  SHARE_SETTLE_MS,
  sharesPrivateNames,
  storyShareCard,
  type StoryShareOptions,
  useStoryShare,
} from './story-share'
import { interactiveTimeline } from './timeline'
import { usePlayerGestures } from './use-player-gestures'
import { useStoryHistory } from './use-story-history'

/** Longest the player waits for `prepare()` before switching anyway. */
export const PREPARE_TIMEOUT_MS = 300

/** Story progress at which the share button fades in (storyboard §0.2: after 70%). */
export const SHARE_AT = 0.7

/**
 * Pause reasons that also pause the music. The others (a swipe, a focused input, a share sheet,
 * a story's own hold) are short or ask for the user's attention, and the music plays on.
 */
const MUSIC_PAUSE: readonly PauseReason[] = ['user', 'hold', 'hidden']

export interface StoryPlayerProps {
  stories: readonly StoryDefinition[]
  vm: ViewModel
  services: StoryServices
  /** The persistent universe; the player only tweens its scene. */
  universe?: Pick<UniverseRenderer, 'setScene'> | null
  /** Close: button, Esc, swipe down, history back. Called once. */
  onClose: () => void
  /** Played past the last item. Defaults to closing. */
  onEnd?: () => void
  initialIndex?: number
  /** Share-frame rendering and share environment; tests and labs override it. */
  shareOptions?: StoryShareOptions
}

/** Resolve `prepare()`, but never wait more than PREPARE_TIMEOUT_MS. Errors are logged. */
async function prepareWithin(story: StoryDefinition, vm: ViewModel): Promise<void> {
  let timer = 0
  try {
    await Promise.race([
      Promise.resolve().then(() => story.prepare(vm)),
      new Promise<void>((resolve) => {
        timer = window.setTimeout(resolve, PREPARE_TIMEOUT_MS)
      }),
    ])
  } catch (error) {
    console.error(`[story-player] prepare() failed for "${story.id}"`, error)
  } finally {
    window.clearTimeout(timer)
  }
}

function valueFor(map: ReadonlyMap<string, MotionValue<number>>, key: string) {
  const value = map.get(key)
  if (!value) throw new Error(`[story-player] no progress value for "${key}"`)
  return value
}

function announcementFor(item: PlayerItem | undefined, vm: ViewModel): string {
  if (!item) return ''
  if (item.kind === 'act') return actAnnouncement(item.act)
  try {
    return item.story.announce(vm)
  } catch (error) {
    console.error(`[story-player] announce() threw for "${item.story.id}"`, error)
    return ''
  }
}

function ShareGlyph() {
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
      <path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M6 12.5V19a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-6.5" />
    </svg>
  )
}

function PauseGlyph({ paused }: { paused: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true" focusable="false">
      {paused ? <path d="M8 5.5v13l10-6.5z" /> : <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />}
    </svg>
  )
}

/** Marks a page `inert` from the moment it starts leaving. */
function PresenceInert({ children }: { children: ReactNode }) {
  const present = useIsPresent()
  return (
    <div className="absolute inset-0" inert={!present}>
      {children}
      <RemoveWhenSettled />
    </div>
  )
}

/**
 * A page that has left (exit done: invisible and inert) is unmounted once the switch has settled,
 * in an idle slot (P3): unmounting a story the moment its exit ends was a long task in the
 * middle of the switch.
 */
function RemoveWhenSettled() {
  const [present, safeToRemove] = usePresence()
  useEffect(() => {
    if (present) return
    let idle: number | null = null
    const timer = window.setTimeout(() => {
      if (typeof requestIdleCallback === 'function')
        idle = requestIdleCallback(() => safeToRemove(), { timeout: 1000 })
      else safeToRemove()
    }, SHARE_SETTLE_MS)
    return () => {
      window.clearTimeout(timer)
      if (idle !== null) cancelIdleCallback(idle)
    }
  }, [present, safeToRemove])
  return null
}

interface PageProps {
  item: PlayerItem
  vm: ViewModel
  services: StoryServices
  progress: MotionValue<number>
  paused: boolean
  /** The player shows this page now. Combined with presence: a leaving page is never active. */
  active: boolean
  direction: Direction
  reducedMotion: boolean
  onInteractiveDone: () => void
  advanceNow: () => void
  hold: (on: boolean) => void
  setShareFrame: (spec: CardSpec<'story'> | null) => void
  onError: (key: string) => void
}

function PageContent({
  item,
  vm,
  services,
  progress,
  paused,
  active,
  direction,
  reducedMotion,
  onInteractiveDone,
  advanceNow,
  hold,
  setShareFrame,
  onError,
}: PageProps) {
  const spec = useMemo(() => timelineOf(item), [item])
  // AnimatePresence keeps a leaving page's last props, so `active` alone would
  // stay true while it exits; presence turns it off the moment it starts leaving.
  // Outside AnimatePresence (the pre-mounted next page) useIsPresent is true.
  const present = useIsPresent()
  const isActive = active && present
  return (
    <StoryTimelineProvider
      progress={progress}
      spec={spec}
      direction={direction}
      reducedMotion={reducedMotion}
    >
      {item.kind === 'act' ? (
        <ActCard act={item.act} />
      ) : (
        <StoryBoundary storyId={item.story.id} onError={() => onError(item.key)}>
          <item.story.Component
            vm={vm}
            progress={progress}
            paused={paused}
            active={isActive}
            direction={direction}
            reducedMotion={reducedMotion}
            onInteractiveDone={onInteractiveDone}
            advanceNow={advanceNow}
            hold={hold}
            setShareFrame={setShareFrame}
            services={services}
          />
        </StoryBoundary>
      )}
    </StoryTimelineProvider>
  )
}

/**
 * The stories player (PLAN-impl §2.3-3). Owns the clock, navigation,
 * gestures, keyboard, history entry, focus and announcements. Stories get a
 * `progress` MotionValue and render; they never keep time themselves.
 *
 * Mounts one step after its route (P3): the router commits /story in one synchronous render,
 * and the player inside it would make that F5 -> P0 frame a long task. As a transition React
 * renders it in slices of a few ms instead.
 */
export function StoryPlayer(props: StoryPlayerProps) {
  const [mounted, setMounted] = useState(false)
  // Who had focus when the player was asked for: by the time the body is up, it may not any more.
  const [opener] = useState(() => (typeof document === 'undefined' ? null : document.activeElement))
  useEffect(() => startTransition(() => setMounted(true)), [])
  return mounted ? <PlayerBody {...props} opener={opener} /> : null
}

function PlayerBody({
  stories,
  vm,
  services,
  universe,
  onClose,
  onEnd,
  initialIndex = 0,
  shareOptions,
  opener,
}: StoryPlayerProps & { opener: Element | null }) {
  const reducedMotion = useReducedMotion()
  // Services are a snapshot from mount (see buildPlaylist): a decline or a
  // backend change mid-play never reshuffles the list under the player.
  const [servicesAtStart] = useState(services)
  const items = useMemo(
    () => buildPlaylist(stories, vm, servicesAtStart),
    [stories, vm, servicesAtStart],
  )
  const segments = useMemo(() => storyItems(items), [items])

  const [index, setIndex] = useState(() => Math.min(Math.max(initialIndex, 0), items.length - 1))
  const [direction, setDirection] = useState<Direction>(1)
  const [paused, setPaused] = useState(false)
  const [userPaused, setUserPaused] = useState(false)
  const [uiHidden, setUiHidden] = useState(false)
  /** Key of the interactive item answered during this visit (cleared on every switch). */
  const [answeredKey, setAnsweredKey] = useState<string | null>(null)
  /** The current item's live share frame (StoryProps.setShareFrame); cleared on every switch. */
  const [liveShare, setLiveShare] = useState<LiveShareFrame | null>(null)
  /** Key of the interactive item left unanswered for `breatheAfterMs` during this visit. */
  const [breathingKey, setBreathingKey] = useState<string | null>(null)
  const breathingKeyRef = useRef<string | null>(null)
  /** Key of the item whose progress reached SHARE_AT during this visit. */
  const [shareReadyKey, setShareReadyKey] = useState<string | null>(null)
  const shareReadyKeyRef = useRef<string | null>(null)
  /** Object URL shown in the long-press save sheet (iOS without file sharing). */
  const [saveSheet, setSaveSheet] = useState<string | null>(null)
  /**
   * 「分享圖包含私人 repo」: off by default. Kept for this player only (memory, never
   * stored); it carries to the next story whose share frame names a private repo.
   */
  const [revealPrivate, setRevealPrivate] = useState(false)
  const revealPrivateId = useId()

  const rootRef = useRef<HTMLDivElement>(null)
  const itemsRef = useRef(items)
  const indexRef = useRef(index)
  /** Where navigation is heading (may run ahead of `index` while preparing). */
  const targetRef = useRef(index)
  const navToken = useRef(0)
  /** Stories that threw: skipped from now on (ref for callbacks, state for render). */
  const failed = useRef(new Set<string>())
  const [failedKeys, setFailedKeys] = useState<ReadonlySet<string>>(() => new Set())
  const markFailed = useCallback((key: string) => {
    failed.current.add(key)
    setFailedKeys(new Set(failed.current))
  }, [])
  const prepared = useRef(new Map<string, Promise<void>>())
  const lastSceneKey = useRef<string | null>(null)
  const actRef = useRef<number | null>(null)

  // One progress value per item: an exiting page keeps its own, frozen value.
  // Preloaded pages get a separate value that stays at 0.
  const progressValues = useMemo(
    () => new Map(items.map((item) => [item.key, motionValue(0)] as const)),
    [items],
  )
  const preloadProgress = useMemo(
    () => new Map(items.map((item) => [item.key, motionValue(0)] as const)),
    [items],
  )
  const progressValuesRef = useRef(progressValues)
  const barFill = useMotionValue(0)
  const dismissY = useMotionValue(0)
  const dismissScale = useMotionValue(1)
  const swipeX = useMotionValue(0)
  const gestureValues = useMemo(
    () => ({ dismissY, dismissScale, swipeX }),
    [dismissY, dismissScale, swipeX],
  )

  /** Set once setReason exists (below); go() calls it on every switch. */
  const releaseStoryHold = useRef<() => void>(() => {})
  /** Set once setReason exists (below); go() closes any share sheet on every switch. */
  const releaseShare = useRef<() => void>(() => {})
  const requestClose = useStoryHistory(onClose)
  const end = useCallback(() => (onEnd ? onEnd() : requestClose()), [onEnd, requestClose])

  const go = useCallback(
    async (to: number | null, dir: Direction) => {
      const list = itemsRef.current
      // Skip stories that already failed, in the direction of travel.
      while (to !== null && failed.current.has(list[to]?.key ?? '')) {
        to = dir === 1 ? nextIndex(list, to) : prevIndex(list, to)
      }
      if (to === null) {
        if (dir === 1) end()
        return
      }
      const token = ++navToken.current
      targetRef.current = to
      const item = list[to]
      if (item?.kind === 'story') {
        let p = prepared.current.get(item.key)
        if (!p) {
          p = prepareWithin(item.story, vm)
          prepared.current.set(item.key, p)
        }
        await p
      }
      if (token !== navToken.current) return
      // A transition (P3): React renders the incoming page in slices of a few ms instead of one
      // long task, so the outgoing page keeps its frames until the new one commits.
      startTransition(() => {
        // A story's own hold never outlives it.
        releaseStoryHold.current()
        releaseShare.current()
        shareReadyKeyRef.current = null
        setShareReadyKey(null)
        setAnsweredKey(null)
        setLiveShare(null)
        breathingKeyRef.current = null
        setBreathingKey(null)
        setDirection(dir)
        setIndex(to)
      })
    },
    [end, vm],
  )

  // ── Clock ────────────────────────────────────────────────────────────────
  const currentKey = useRef<string>('')
  /** The item advanceNow() already moved on from during this visit. */
  const advancedKey = useRef<string | null>(null)
  const goRef = useRef(go)
  /** musicCue() of the current item: where the music was when it started (null: free-running). */
  const musicCueRef = useRef<number | null>(null)
  const [clock] = useState(() => new StoryClock())
  useEffect(() => {
    clock.connect({
      progress: (value) => {
        progressValuesRef.current.get(currentKey.current)?.set(value)
        // Before the act 1 card: keep the music's intro on the story clock (music-cue.ts).
        const cue = musicCueRef.current
        if (cue !== null && !clock.paused) {
          const target = cue + clock.elapsedMs / 1000
          // Compared at this frame's timestamp, which the clock's elapsed time was taken at.
          const frame = 'timeline' in document ? document.timeline.currentTime : null
          const at = typeof frame === 'number' ? frame : performance.now()
          if (target < MUSIC_TRIM_UNTIL_S) {
            storyMusic.alignIntro(target, MUSIC_TRIM_TOLERANCE_S, at)
          }
        }
        const item = itemsRef.current[indexRef.current]
        if (item?.kind === 'story' && item.duration === 'interactive') {
          const { split } = interactiveTimeline
          barFill.set(Math.max(0, (value - split) / (1 - split)))
        } else barFill.set(item?.kind === 'story' ? value : 0)
        const key = currentKey.current
        // Past 70%: the share button may fade in (once per visit).
        if (value >= SHARE_AT && shareReadyKeyRef.current !== key) {
          shareReadyKeyRef.current = key
          setShareReadyKey(key)
        }
        // Unanswered for a while: start breathing (once per visit).
        if (
          clock.waitingForAnswer &&
          clock.elapsedMs >= interactiveTimeline.breatheAfterMs &&
          breathingKeyRef.current !== key
        ) {
          breathingKeyRef.current = key
          setBreathingKey(key)
        }
      },
      complete: () => void goRef.current(nextIndex(itemsRef.current, targetRef.current), 1),
    })
  }, [clock, barFill])

  const setReason = useCallback(
    (reason: PauseReason, on: boolean) => {
      if (on) clock.pause(reason)
      else clock.resume(reason)
      setPaused(clock.paused)
      storyMusic.hold(MUSIC_PAUSE.some((r) => clock.has(r)))
    },
    [clock],
  )

  useEffect(() => {
    releaseStoryHold.current = () => {
      if (clock.has('story')) setReason('story', false)
    }
    releaseShare.current = () => {
      setSaveSheet(null)
      if (clock.has('share')) setReason('share', false)
    }
  }, [clock, setReason])

  useEffect(() => {
    itemsRef.current = items
    progressValuesRef.current = progressValues
    goRef.current = go
  }, [items, progressValues, go])

  // The player opens in two commits (P3): first itself (the frame, chrome, focus), then, as a
  // transition React renders in slices, the first page. One commit of both was a long task in
  // the middle of F5 -> P0. The clock starts with the page, so no story time passes unseen.
  const [opened, setOpened] = useState(false)
  useEffect(() => startTransition(() => setOpened(true)), [])

  // ── Music ────────────────────────────────────────────────────────────────
  /** Line the music up with the start of item `at` (the act 1 card lands on the drop). */
  const cueMusic = useCallback((at: number) => {
    const cue = musicCue(itemsRef.current, at)
    musicCueRef.current = cue
    if (cue === TRACK.dropS) storyMusic.drop()
    else if (cue !== null) storyMusic.alignIntro(cue)
    else storyMusic.ensurePlaying(TRACK.dropS)
  }, [])
  // Start the audio now if the page may (it had a gesture: F5's start button), else on the
  // first gesture in the player; the music then comes in where the stories are.
  useAudioUnlock()
  useEffect(() => {
    // The recap always opens with its music: a mute from the flow (the agent's long wait) does not
    // carry over. A muted quiet loop stops at once rather than fading in audibly first.
    if (storyMusic.isMuted()) {
      storyMusic.stopAmbient(0.05)
      storyMusic.setMuted(false)
    }
    // On close the music is left to the page that follows (SiteMusic): the cards keep the band,
    // home fades it into the quiet loop, anything else fades it out.
    return () => storyMusic.hold(false)
  }, [])

  // Load the item whenever the index commits.
  useEffect(() => {
    const item = items[index]
    if (!item || !opened) return
    indexRef.current = index
    targetRef.current = index
    currentKey.current = item.key
    advancedKey.current = null
    // The cue first: load() reports progress 0, and the intro trim reads the current cue.
    cueMusic(index)
    clock.load(timelineOf(item))

    // Universe: tween to the scene of this item (an act card shows the first
    // story it introduces). Act changes take the longer act tween.
    const source = sceneSource(items, index)
    const actChanged = actRef.current !== null && actRef.current !== item.act
    actRef.current = item.act
    if (universe && source && source.key !== lastSceneKey.current) {
      lastSceneKey.current = source.key
      try {
        const timing = reducedMotion
          ? universeTiming.reduced
          : item.kind === 'act' || actChanged
            ? universeTiming.act
            : universeTiming.story
        universe.setScene(source.story.scene(vm), { duration: timing.duration })
      } catch (error) {
        console.error(`[story-player] scene() failed for "${source.story.id}"`, error)
      }
    }

    // Warm up the next story's prepare() so the switch rarely waits.
    const next = nextIndex(items, index)
    const nextItem = next === null ? undefined : items[next]
    if (nextItem?.kind === 'story' && !prepared.current.has(nextItem.key)) {
      prepared.current.set(nextItem.key, prepareWithin(nextItem.story, vm))
    }
  }, [index, items, vm, universe, reducedMotion, clock, opened, cueMusic])

  // The hidden next page mounts with the switch but stays out of layout (display: none) until the
  // switch has settled (P3): laying it out with the switch doubled the work of the switch's
  // frame. Mounted at once, a next story that throws is still known before anyone taps on.
  const [settledKey, setSettledKey] = useState<string | null>(null)
  useEffect(() => {
    const key = items[index]?.key
    if (!key) return
    let idle: number | null = null
    const timer = window.setTimeout(() => {
      const settle = () => startTransition(() => setSettledKey(key))
      if (typeof requestIdleCallback === 'function')
        idle = requestIdleCallback(settle, { timeout: 1000 })
      else settle()
    }, SHARE_SETTLE_MS)
    return () => {
      window.clearTimeout(timer)
      if (idle !== null) cancelIdleCallback(idle)
    }
  }, [index, items])

  // rAF loop: the only source of story time.
  useEffect(() => {
    if (!opened) return
    let raf = 0
    const loop = (ts: number) => {
      clock.tick(ts)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [clock, opened])

  // Background tabs pause; coming back resumes without a jump.
  useEffect(() => {
    const onVisibility = () => setReason('hidden', document.visibilityState === 'hidden')
    onVisibility()
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [setReason])

  // A focused text input stops playback and every gesture.
  useEffect(() => {
    const onFocus = () => setReason('focus', isTextEntry(document.activeElement))
    // focusout fires before the next element gets focus: check once it settled.
    const onBlur = () => queueMicrotask(onFocus)
    document.addEventListener('focusin', onFocus)
    document.addEventListener('focusout', onBlur)
    return () => {
      document.removeEventListener('focusin', onFocus)
      document.removeEventListener('focusout', onBlur)
    }
  }, [setReason])

  // ── Navigation ───────────────────────────────────────────────────────────
  /**
   * Before the act 1 card the intro of the music counts down to it (music-cue.ts): nothing skips
   * ahead until EXPLORE has appeared. Pausing still works (the music pauses with the clock), and
   * so does going back (the prologue restarts with its music).
   */
  const introLocked = useCallback(() => {
    const card = itemsRef.current.findIndex((i) => i.kind === 'act' && i.act === 1)
    return card >= 0 && targetRef.current < card
  }, [])
  const forward = useCallback(() => {
    if (introLocked()) return
    void go(nextIndex(itemsRef.current, targetRef.current), 1)
  }, [go, introLocked])
  const back = useCallback(() => {
    const p = prevIndex(itemsRef.current, targetRef.current)
    if (p === null) {
      cueMusic(targetRef.current)
      clock.restart()
      return
    }
    void go(p, -1)
  }, [go, clock, cueMusic])
  const nextAct = useCallback(() => {
    if (introLocked()) return
    void go(nextActIndex(itemsRef.current, targetRef.current), 1)
  }, [go, introLocked])
  const prevAct = useCallback(
    () => void go(prevActIndex(itemsRef.current, targetRef.current), -1),
    [go],
  )
  const togglePause = useCallback(() => {
    const next = !clock.has('user')
    setReason('user', next)
    setUserPaused(next)
  }, [clock, setReason])

  // Stable per-item callbacks; only the current item's call counts.
  const doneCallbacks = useMemo(
    () =>
      new Map(
        items.map(
          (item) =>
            [
              item.key,
              () => {
                if (currentKey.current !== item.key) return
                clock.markInteractiveDone()
                setAnsweredKey(item.key)
              },
            ] as const,
        ),
      ),
    [items, clock],
  )
  // advanceNow: finish the current item and go straight to the next one. The
  // target is computed from the item itself, so a double call cannot skip two.
  const advanceCallbacks = useMemo(
    () =>
      new Map(
        items.map(
          (item, at) =>
            [
              item.key,
              () => {
                // Once per visit: on the last story a second call would end the player twice.
                if (currentKey.current !== item.key || advancedKey.current === item.key) return
                advancedKey.current = item.key
                clock.markInteractiveDone()
                setAnsweredKey(item.key)
                void goRef.current(nextIndex(itemsRef.current, at), 1)
              },
            ] as const,
        ),
      ),
    [items, clock],
  )
  const noop = useCallback(() => {}, [])
  // Story holds (StoryProps.hold): only the current item's call counts.
  const holdCallbacks = useMemo(
    () =>
      new Map(
        items.map(
          (item) =>
            [
              item.key,
              (on: boolean) => {
                if (currentKey.current !== item.key) return
                setReason('story', on)
              },
            ] as const,
        ),
      ),
    [items, setReason],
  )
  // Live share frames (StoryProps.setShareFrame): only the item being shown counts. The target,
  // not currentKey: a story calls this from its effects, which run before the player's own
  // effect records the new current key.
  const shareFrameCallbacks = useMemo(
    () =>
      new Map(
        items.map(
          (item) =>
            [
              item.key,
              (spec: CardSpec<'story'> | null) => {
                if (itemsRef.current[targetRef.current]?.key !== item.key) return
                setLiveShare({ key: item.key, spec })
              },
            ] as const,
        ),
      ),
    [items],
  )
  // Never leak a held clock past the player.
  useEffect(() => () => clock.resume('story'), [clock])

  const onStoryError = useCallback(
    (key: string) => {
      markFailed(key)
      const list = itemsRef.current
      // The page being switched to counts too: it throws on mount, before the effect that makes
      // it current runs (it used to fail earlier, hidden, as the pre-mounted next page).
      if (key !== currentKey.current && key !== list[targetRef.current]?.key) return
      const at = list.findIndex((item) => item.key === key)
      void go(direction === 1 ? nextIndex(list, at) : prevIndex(list, at), direction)
    },
    [go, direction, markFailed],
  )

  usePlayerGestures(
    rootRef,
    {
      back,
      forward,
      prevAct,
      nextAct,
      close: requestClose,
      hold: (on) => setReason('hold', on),
      hideUi: setUiHidden,
      drag: (on) => setReason('drag', on),
      waitingForAnswer: () => clock.waitingForAnswer,
      hasPrevAct: () => prevActIndex(itemsRef.current, targetRef.current) !== null,
      hasNextAct: () =>
        !introLocked() && nextActIndex(itemsRef.current, targetRef.current) !== null,
    },
    gestureValues,
  )

  // ── Keyboard ─────────────────────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
      if (saveSheet !== null) {
        // The save sheet is open: Escape closes it, nothing else navigates.
        if (e.key === 'Escape') {
          e.preventDefault()
          releaseShare.current()
        }
        return
      }
      const target = e.target instanceof Element ? e.target : null
      if (isTextEntry(target)) return
      if (e.key === 'ArrowLeft') back()
      else if (e.key === 'ArrowRight') forward()
      else if (e.key === 'Escape') requestClose()
      else if (e.key === ' ' || e.code === 'Space') {
        // Space on a focused button presses that button instead.
        if (target?.closest('button, [role="radio"], [role="button"]')) return
        togglePause()
      } else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [back, forward, requestClose, togglePause, saveSheet])

  // ── Focus: into the player on open, back where it was on close ───────────
  useEffect(() => {
    const previous = opener ?? document.activeElement
    // In a task of its own (P3): focus() forces the style recalculation of the page that just
    // opened, 18 ms of the 56 ms commit at 4x CPU. A message, not a timer: timers can be held
    // (tests freeze the page clock) and focus has to follow the open at once.
    const channel = new MessageChannel()
    channel.port1.onmessage = () => rootRef.current?.focus({ preventScroll: true })
    channel.port2.postMessage(null)
    return () => {
      channel.port1.close()
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true })
    }
  }, [opener])

  // ── Render ───────────────────────────────────────────────────────────────
  const item = items[index]
  const storyItem = item?.kind === 'story' ? item : null
  const liveOverride = storyItem !== null && liveShare?.key === storyItem.key
  // The switch only where it changes the image: the visit's own frame names a private repo.
  const offerPrivate = useMemo(
    () => storyItem !== null && !liveOverride && sharesPrivateNames(storyItem.story, vm),
    [storyItem, liveOverride, vm],
  )
  const reveal = offerPrivate && revealPrivate
  const share = useStoryShare(
    storyItem?.key ?? null,
    storyItem?.story ?? null,
    vm,
    shareOptions,
    liveShare,
    reveal,
  )
  const shareVisible = share !== null && shareReadyKey === share.key && !uiHidden
  /** The PNG matches the switch; right after a flip the other one is still being made. */
  const shareCurrent = share !== null && share.revealPrivate === reveal

  // Synchronous in the tap: the PNG was made while the story played (iOS needs it).
  const onShare = () => {
    if (!share || !shareCurrent) return
    setReason('share', true)
    const outcome = shareNow(share.prepared, shareOptions?.env, { url: share.url })
    track({ name: 'share_click', card: storyShareCard(share.id) })
    void outcome.then((out) => {
      if (out.kind === 'show-image' && currentKey.current === share.key) setSaveSheet(out.url)
      else if (currentKey.current === share.key) setReason('share', false)
    })
  }
  const closeSaveSheet = () => releaseShare.current()
  // The save sheet is modal: focus its close button, then return to the player.
  const saveCloseRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (saveSheet === null) return
    saveCloseRef.current?.focus({ preventScroll: true })
    const root = rootRef.current
    return () => root?.focus({ preventScroll: true })
  }, [saveSheet])

  const waiting =
    item?.kind === 'story' && item.duration === 'interactive' && answeredKey !== item.key
  const breathing = waiting && breathingKey === item.key
  const announcement = useMemo(() => announcementFor(item, vm), [item, vm])
  const nextItemIndex = nextIndex(items, index)
  const preload = nextItemIndex === null ? undefined : items[nextItemIndex]
  const preloadLaidOut = settledKey === item?.key
  const currentSegment =
    item?.kind === 'story' ? item.segment : (sceneSource(items, index)?.segment ?? segments.length)

  const pageVariants = useMemo(
    () => ({
      enter: { opacity: 0 },
      center: {
        opacity: 1,
        transition: reducedMotion ? transition.crossfade : { duration: 0 },
      },
      exit: (dir: Direction) =>
        reducedMotion
          ? { opacity: 0, transition: transition.crossfade }
          : { opacity: 0, y: exitY(dir), transition: transition.exit },
    }),
    [reducedMotion],
  )

  if (!item) return null

  return (
    <m.div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={flowCopy.playerLabel.text}
      tabIndex={-1}
      className="fixed inset-0 z-10 flex h-dvh touch-surface flex-col overflow-hidden text-cream outline-none text-halo"
      style={{ y: dismissY, scale: dismissScale }}
      data-story-player
      // Every word and control of a story gets a quiet floor; the universe keeps the rest.
      data-legible-text
      data-item={item.key}
      data-index={index}
      data-paused={paused || undefined}
      data-ui-hidden={uiHidden || undefined}
      data-waiting={waiting || undefined}
      data-breathing={breathing || undefined}
    >
      <div aria-live="polite" className="sr-only" data-announcer>
        {announcement}
      </div>

      <m.div
        className="story-frame relative mx-auto aspect-9/16 h-full max-w-full py-safe px-safe"
        style={{ x: swipeX }}
      >
        {/* Both pages are absolute and fill the frame, so the leaving one needs no popLayout
            (P3: its measurement forced a layout inside the switch's task). */}
        {opened ? (
          <AnimatePresence custom={direction} initial={false}>
            <m.div
              key={item.key}
              className="absolute inset-0 will-change-transform story-type"
              custom={direction}
              variants={pageVariants}
              initial="enter"
              animate="center"
              exit="exit"
              data-page={item.key}
            >
              <PresenceInert>
                <PageContent
                  item={item}
                  vm={vm}
                  services={services}
                  progress={valueFor(progressValues, item.key)}
                  paused={paused}
                  active
                  direction={direction}
                  reducedMotion={reducedMotion}
                  onInteractiveDone={doneCallbacks.get(item.key) ?? noop}
                  advanceNow={advanceCallbacks.get(item.key) ?? noop}
                  hold={holdCallbacks.get(item.key) ?? noop}
                  setShareFrame={shareFrameCallbacks.get(item.key) ?? noop}
                  onError={onStoryError}
                />
              </PresenceInert>
            </m.div>
          </AnimatePresence>
        ) : null}

        {preload?.kind === 'story' && !failedKeys.has(preload.key) ? (
          <div
            key={`preload-${preload.key}`}
            className={cn(
              'pointer-events-none absolute inset-0 story-type',
              preloadLaidOut ? 'invisible will-change-transform' : 'hidden',
            )}
            aria-hidden="true"
            inert
            data-preload={preload.key}
            data-preload-laid-out={preloadLaidOut || undefined}
          >
            <PageContent
              item={preload}
              vm={vm}
              services={services}
              progress={valueFor(preloadProgress, preload.key)}
              paused
              active={false}
              direction={1}
              reducedMotion={reducedMotion}
              onInteractiveDone={noop}
              advanceNow={noop}
              hold={noop}
              setShareFrame={noop}
              onError={markFailed}
            />
          </div>
        ) : null}

        {/* Share (storyboard §0.2): Z4 bottom-right, fades in after 70%. */}
        <AnimatePresence>
          {shareVisible ? (
            <m.div
              key={`share-${share.key}`}
              className="absolute top-78/100 right-4 flex h-8/100 items-end"
              initial={{ opacity: 0 }}
              animate={{
                opacity: 1,
                transition: reducedMotion ? transition.crossfade : transition.enter,
              }}
              exit={{ opacity: 0, transition: transition.exitFast }}
              // A tap on the button while it waits for the switch's PNG never navigates.
              data-no-tap
              data-player-share-slot
            >
              <Button
                size="icon"
                variant="ghost"
                aria-label={flowCopy.playerShare.text}
                onClick={onShare}
                disabled={!shareCurrent}
                data-player-share={share.prepared.route}
              >
                <ShareGlyph />
              </Button>
            </m.div>
          ) : null}
          {/* Under the share button, in the frame's empty bottom band (below Z4): only when the
              image would change with private repos. Unchecked, a private repo gives way to the
              top public one (or reads act1.privateRepo when there is none). */}
          {shareVisible && offerPrivate ? (
            <m.div
              key={`share-private-${share.key}`}
              className="absolute top-86/100 right-4 mt-2"
              initial={{ opacity: 0 }}
              animate={{
                opacity: 1,
                transition: reducedMotion ? transition.crossfade : transition.enter,
              }}
              exit={{ opacity: 0, transition: transition.exitFast }}
              data-no-tap
              data-player-share-private
            >
              <label
                htmlFor={revealPrivateId}
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-full border border-hairline bg-surface ps-3 pe-4 text-sm font-medium text-cream"
              >
                <Checkbox
                  id={revealPrivateId}
                  checked={revealPrivate}
                  onCheckedChange={(on) => setRevealPrivate(on === true)}
                />
                {cardsCopy.sharePrivateRepos.text}
              </label>
            </m.div>
          ) : null}
        </AnimatePresence>
      </m.div>

      <m.div
        className="absolute inset-x-0 top-0 flex flex-col gap-2 pt-safe-2 px-safe-3"
        animate={{ opacity: uiHidden ? 0 : 1 }}
        transition={transition.exit}
        inert={uiHidden}
        data-chrome
      >
        <ProgressBar
          segments={segments}
          current={currentSegment}
          fill={barFill}
          breathing={breathing}
          reducedMotion={reducedMotion}
        />
        {/* The key visual's card header (CONCEPT.jpg): the brand line, wide and quiet. */}
        <div className="flex items-center justify-between">
          <p
            className="ps-2 type-display text-xs text-cream-muted"
            aria-hidden="true"
            data-chrome-brand
          >
            {cardsCopy.brand.text}
          </p>
          <div className="flex">
            <MusicToggle />
            <Button
              size="icon"
              variant="ghost"
              aria-label={userPaused ? flowCopy.play.text : flowCopy.pause.text}
              onClick={togglePause}
              data-player-pause
            >
              <PauseGlyph paused={userPaused} />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              aria-label={flowCopy.close.text}
              onClick={requestClose}
              data-player-close
            >
              <CloseIcon />
            </Button>
          </div>
        </div>
      </m.div>

      {/*
       * Long-press save sheet (iOS without file sharing). Portalled out of the player: its
       * gesture surface turns off the iOS callout and the context menu, which is exactly
       * the long press this sheet needs.
       */}
      {saveSheet !== null
        ? createPortal(
            <div
              className="fixed inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-navy-veil pt-safe-4 px-safe-6 pb-safe-4 text-cream"
              role="dialog"
              aria-modal="true"
              aria-label={flowCopy.playerShareImage.text}
              data-no-tap
              data-player-save-sheet
            >
              <img
                src={saveSheet}
                alt={flowCopy.playerShareImage.text}
                className="h-auto max-h-3/4 w-auto max-w-full rounded-xl"
              />
              <p className="text-sm text-cream-muted">{flowCopy.playerSaveHint.text}</p>
              <Button
                size="icon"
                variant="ghost"
                aria-label={flowCopy.close.text}
                onClick={closeSaveSheet}
                ref={saveCloseRef}
                data-player-save-close
              >
                <CloseIcon />
              </Button>
            </div>,
            document.body,
          )
        : null}
    </m.div>
  )
}
