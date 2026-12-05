import { flowCopy } from '@unwrapped/content/copy/flow'
import type {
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
} from 'motion/react'
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { useReducedMotion } from '@/app'
import { StoryTimelineProvider } from '@/motion'
import { exitY, transition, universe as universeTiming } from '@/styles/motion'
import { Button, CloseIcon } from '@/ui'

import { ActCard, actAnnouncement } from './act-card'
import { StoryClock, type PauseReason } from './clock'
import { isTextEntry } from './gestures'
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
import { interactiveTimeline } from './timeline'
import { usePlayerGestures } from './use-player-gestures'
import { useStoryHistory } from './use-story-history'

/** Longest the player waits for `prepare()` before switching anyway. */
export const PREPARE_TIMEOUT_MS = 300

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
    </div>
  )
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
  hold: (on: boolean) => void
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
  hold,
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
            hold={hold}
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
 */
export function StoryPlayer({
  stories,
  vm,
  services,
  universe,
  onClose,
  onEnd,
  initialIndex = 0,
}: StoryPlayerProps) {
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
  /** Key of the interactive item left unanswered for `breatheAfterMs` during this visit. */
  const [breathingKey, setBreathingKey] = useState<string | null>(null)
  const breathingKeyRef = useRef<string | null>(null)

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
      // A story's own hold never outlives it.
      releaseStoryHold.current()
      setAnsweredKey(null)
      breathingKeyRef.current = null
      setBreathingKey(null)
      setDirection(dir)
      setIndex(to)
    },
    [end, vm],
  )

  // ── Clock ────────────────────────────────────────────────────────────────
  const currentKey = useRef<string>('')
  const goRef = useRef(go)
  const [clock] = useState(() => new StoryClock())
  useEffect(() => {
    clock.connect({
      progress: (value) => {
        progressValuesRef.current.get(currentKey.current)?.set(value)
        const item = itemsRef.current[indexRef.current]
        if (item?.kind === 'story' && item.duration === 'interactive') {
          const { split } = interactiveTimeline
          barFill.set(Math.max(0, (value - split) / (1 - split)))
        } else barFill.set(item?.kind === 'story' ? value : 0)
        // Unanswered for a while: start breathing (once per visit).
        const key = currentKey.current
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
    },
    [clock],
  )

  useEffect(() => {
    releaseStoryHold.current = () => {
      if (clock.has('story')) setReason('story', false)
    }
  }, [clock, setReason])

  useEffect(() => {
    itemsRef.current = items
    progressValuesRef.current = progressValues
    goRef.current = go
  }, [items, progressValues, go])

  // Load the item whenever the index commits.
  useEffect(() => {
    const item = items[index]
    if (!item) return
    indexRef.current = index
    targetRef.current = index
    currentKey.current = item.key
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
  }, [index, items, vm, universe, reducedMotion, clock])

  // rAF loop: the only source of story time.
  useEffect(() => {
    let raf = 0
    const loop = (ts: number) => {
      clock.tick(ts)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [clock])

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
  const forward = useCallback(
    () => void go(nextIndex(itemsRef.current, targetRef.current), 1),
    [go],
  )
  const back = useCallback(() => {
    const p = prevIndex(itemsRef.current, targetRef.current)
    if (p === null) {
      clock.restart()
      return
    }
    void go(p, -1)
  }, [go, clock])
  const nextAct = useCallback(
    () => void go(nextActIndex(itemsRef.current, targetRef.current), 1),
    [go],
  )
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
  // Never leak a held clock past the player.
  useEffect(() => () => clock.resume('story'), [clock])

  const onStoryError = useCallback(
    (key: string) => {
      markFailed(key)
      if (key !== currentKey.current) return
      const list = itemsRef.current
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
      hasNextAct: () => nextActIndex(itemsRef.current, targetRef.current) !== null,
    },
    gestureValues,
  )

  // ── Keyboard ─────────────────────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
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
  }, [back, forward, requestClose, togglePause])

  // ── Focus: into the player on open, back where it was on close ───────────
  useEffect(() => {
    const previous = document.activeElement
    rootRef.current?.focus({ preventScroll: true })
    return () => {
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true })
    }
  }, [])

  // ── Render ───────────────────────────────────────────────────────────────
  const item = items[index]
  const waiting =
    item?.kind === 'story' && item.duration === 'interactive' && answeredKey !== item.key
  const breathing = waiting && breathingKey === item.key
  const announcement = useMemo(() => announcementFor(item, vm), [item, vm])
  const nextItemIndex = nextIndex(items, index)
  const preload = nextItemIndex === null ? undefined : items[nextItemIndex]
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
      className="fixed inset-0 z-10 flex h-dvh touch-surface flex-col overflow-hidden text-cream outline-none"
      style={{ y: dismissY, scale: dismissScale }}
      data-story-player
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
        className="relative mx-auto aspect-9/16 h-full max-w-full py-safe px-safe"
        style={{ x: swipeX }}
      >
        <AnimatePresence mode="popLayout" custom={direction} initial={false}>
          <m.div
            key={item.key}
            className="absolute inset-0 will-change-transform"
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
                hold={holdCallbacks.get(item.key) ?? noop}
                onError={onStoryError}
              />
            </PresenceInert>
          </m.div>
        </AnimatePresence>

        {preload?.kind === 'story' && !failedKeys.has(preload.key) ? (
          <div
            key={`preload-${preload.key}`}
            className="pointer-events-none invisible absolute inset-0 will-change-transform"
            aria-hidden="true"
            inert
            data-preload={preload.key}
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
              hold={noop}
              onError={markFailed}
            />
          </div>
        ) : null}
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
        <div className="flex justify-end">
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
      </m.div>
    </m.div>
  )
}
