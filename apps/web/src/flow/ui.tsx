// Shared pieces of the entry-flow pages: the page frame, timed enters, step dots, the action
// bar and the universe scene hook. Legibility (docs/design/legibility.md): FlowFrame is a
// `data-legible-scope`, so the universe quiets itself under every text block and control in it,
// and it composes the page's scene so the bright galaxy sits where the words aren't. Foreground motion follows motion-grammar §0.3/§7: elements rise in by
// offset.enterY over duration.enter with ease.enter at their storyboard time; a page leaves as
// one, duration.exit with ease.exit. Under reduced motion MotionConfig drops the transforms
// and only opacity crossfades.

import type { UniverseScene } from '@unwrapped/model'
import { AnimatePresence, m, type Transition } from 'motion/react'
import {
  Children,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'

import { cn } from '@/ui'
import { duration, ease, exitY, offset, scale, seconds } from '@/styles/motion'
import {
  type Column,
  type Composition,
  composeScene,
  largestGap,
  type Viewport,
} from '@/universe/compose'
import { useUniverse } from '@/universe/host'
import { collectTargets } from '@/universe/legible'

/** Enter of one element `at` ms after its page appears. */
function enterTransition(at: number, hero: boolean): Transition {
  return {
    delay: seconds(at),
    duration: seconds(hero ? duration.enterHero : duration.enter),
    ease: [...ease.enter],
  }
}

const exitTransition: Transition = { duration: seconds(duration.exit), ease: [...ease.exit] }

export interface EnterProps {
  /** Storyboard enter time in ms. */
  at: number
  /** Hero element: scale.heroFrom + opacity over duration.enterHero. */
  hero?: boolean
  className?: string
  /** Element to render: a list item or section keeps the document structure valid. */
  as?: 'div' | 'li' | 'section'
  children: ReactNode
}

const TAGS = { div: m.div, li: m.li, section: m.section } as const

/** One foreground element entering at its storyboard time and leaving with the page. */
export function Enter({ at, hero = false, className, as = 'div', children }: EnterProps) {
  const Tag = TAGS[as]
  return (
    <Tag
      className={className}
      initial={hero ? { opacity: 0, scale: scale.heroFrom } : { opacity: 0, y: offset.enterY }}
      animate={{ opacity: 1, y: 0, scale: 1, transition: enterTransition(at, hero) }}
      exit={{ opacity: 0, y: exitY(1), transition: exitTransition }}
    >
      {children}
    </Tag>
  )
}

// ---------------------------------------------------------------------------
// Composition: useFlowScene gives the scene, FlowFrame the layout; the scene sent to the universe
// is the two combined (universe/compose.ts). Module state, because the page calls useFlowScene
// above its FlowFrame (or, on /start, below it).

type SetScene = (scene: UniverseScene, opts?: { duration?: number }) => void

/** How each route's FlowFrame places the galaxy. Routes not listed keep their scenes as given. */
const ROUTE_COMPOSITION: Record<string, Composition['kind']> = {
  index: 'gap',
  start: 'calm',
  auth: 'calm',
  settings: 'calm',
}

interface FrameLayout {
  composition: Composition
  viewport: Viewport
}

const composer = {
  base: null as { scene: UniverseScene; duration: number } | null,
  frame: null as FrameLayout | null,
  setScene: null as SetScene | null,
  baseDirty: false,
  scheduled: false,
  lastIssued: '',
}

function scheduleCompose(): void {
  if (composer.scheduled) return
  composer.scheduled = true
  queueMicrotask(flushCompose)
}

function flushCompose(): void {
  composer.scheduled = false
  const { base, frame, setScene } = composer
  if (!base || !setScene) return
  const scene = frame ? composeScene(base.scene, frame.composition, frame.viewport) : base.scene
  const key = JSON.stringify(scene)
  // A new page scene always goes out; a layout change only when it moves the camera.
  if (!composer.baseDirty && key === composer.lastIssued) return
  const durationMs = composer.baseDirty ? base.duration : duration.scene
  composer.baseDirty = false
  composer.lastIssued = key
  setScene(scene, { duration: durationMs })
}

/** Round to 8 px so sub-pixel relayouts never move the camera. */
const q8 = (n: number) => Math.round(n / 8) * 8

function measureFrame(main: HTMLElement, kind: Composition['kind']): FrameLayout {
  // The canvas spans the layout viewport: without a classic scrollbar (clientWidth), not innerWidth.
  const viewport = {
    width: q8(document.documentElement.clientWidth || window.innerWidth),
    height: q8(window.innerHeight),
  }
  const r = main.getBoundingClientRect()
  const cs = getComputedStyle(main)
  const column: Column = {
    left: q8(r.left + (parseFloat(cs.paddingLeft) || 0)),
    right: q8(r.right - (parseFloat(cs.paddingRight) || 0)),
  }
  if (kind === 'calm') return { composition: { kind, column }, viewport }
  // Content boxes at scroll 0 (the home page does not scroll).
  const boxes = collectTargets(main).map((el) => {
    const b = el.getBoundingClientRect()
    return { top: b.top + window.scrollY, bottom: b.bottom + window.scrollY }
  })
  const gap = largestGap(boxes, viewport)
  const band = gap ? { top: q8(gap.top), bottom: q8(gap.bottom) } : null
  return { composition: { kind, band, column }, viewport }
}

/** Measure the frame's layout for composition on mount, resize, font load and after enters. */
function useFrameComposition(ref: RefObject<HTMLElement | null>, route: string): void {
  const kind = ROUTE_COMPOSITION[route]
  useLayoutEffect(() => {
    const main = ref.current
    if (!kind || !main) return
    let last = ''
    const measure = () => {
      const frame = measureFrame(main, kind)
      const key = JSON.stringify(frame)
      if (key === last) return
      last = key
      composer.frame = frame
      scheduleCompose()
    }
    measure()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    ro?.observe(main)
    window.addEventListener('resize', measure)
    void document.fonts?.ready.then(measure)
    // Enters start 24 px low and scaled; measure again once they have landed.
    const settled = window.setTimeout(measure, duration.enterHero + 900)
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', measure)
      window.clearTimeout(settled)
      composer.frame = null
      composer.lastIssued = ''
    }
  }, [ref, kind])
}

/**
 * Full-height page column: safe-area padding, 8% side margins on phones, a readable width on
 * desktop. `route` is the `data-route` the e2e and smoke tests look for. A legibility scope:
 * every text block and control inside gets a quiet zone, and ornaments keep out of it.
 */
export function FlowFrame({
  route,
  className,
  children,
}: {
  route: string
  className?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLElement>(null)
  useFrameComposition(ref, route)
  return (
    <main
      ref={ref}
      data-route={route}
      data-legible-scope=""
      className={cn(
        'relative mx-auto flex min-h-dvh w-full max-w-md flex-col pt-safe-6 px-safe-7 pb-safe-6',
        className,
      )}
    >
      {children}
    </main>
  )
}

/**
 * The flow's bottom bar: sticky at the foot of the screen on long pages, at the foot of the
 * column on short ones. Two layers: a 32 px fade into `ink` (`data-action-bar-scrim`), so content
 * scrolling under the bar dissolves instead of being cut, then a solid `ink` box
 * (`data-action-bar-body`) that holds the aside and the buttons. Bar text therefore always sits
 * on solid ink: nothing scrolling behind can show through it. `aside` (a count, a hint) gets its
 * own line above the buttons and never collides with them. Children are the buttons, the primary
 * one last: it takes the remaining width. `note` (the browser-only promise) sits under the
 * buttons, so it stays in view for the whole step.
 */
export function ActionBar({
  aside,
  note,
  className,
  children,
}: {
  aside?: ReactNode
  note?: ReactNode
  className?: string
  children: ReactNode
}) {
  const items = Children.toArray(children)
  const primary = items.pop()
  return (
    <div
      data-action-bar
      data-legible
      className={cn('sticky bottom-0 z-10 mt-6 flex flex-col', className)}
    >
      <div
        aria-hidden="true"
        data-action-bar-scrim
        className="h-8 bg-linear-to-t from-ink to-transparent"
      />
      <div data-action-bar-body className="flex flex-col gap-2 bg-ink pb-safe-4">
        {aside != null && (
          <div data-action-bar-aside className="text-sm text-cream-muted tabular-nums">
            {aside}
          </div>
        )}
        <div className="flex items-center gap-3">
          {items}
          {primary != null && <div className="grid min-w-0 flex-1">{primary}</div>}
        </div>
        {note != null && <div data-action-bar-note>{note}</div>}
      </div>
    </div>
  )
}

/**
 * Leave a page as one (all foreground exits together), then run `after` once Motion reports the
 * exit finished. Render `{visible && children}` inside the returned Presence.
 */
export function usePageExit() {
  const [visible, setVisible] = useState(true)
  const after = useRef<(() => void) | null>(null)
  const leave = useCallback((then: () => void) => {
    after.current = then
    setVisible(false)
  }, [])
  const Presence = useCallback(
    ({ children }: { children: ReactNode }) => (
      <AnimatePresence
        onExitComplete={() => {
          const run = after.current
          after.current = null
          run?.()
        }}
      >
        {children}
      </AnimatePresence>
    ),
    [],
  )
  return { visible, leave, Presence }
}

/** Three dots, the `n`-th lit: only three steps, said without words (storyboard F2–F4). */
export function StepDots({ current }: { current: 1 | 2 | 3 }) {
  return (
    <div className="flex items-center gap-2" aria-hidden="true">
      {[1, 2, 3].map((i) => (
        <span
          key={i}
          className={cn('size-2 rounded-full', i === current ? 'bg-cream' : 'bg-cream-line')}
        />
      ))}
    </div>
  )
}

/**
 * Tween the shared universe to `scene` whenever its identity changes (duration.scene between
 * flow pages, motion-grammar §9). Memoize the scene. Inside a composing FlowFrame the scene is
 * placed for the layout first (the galaxy in the empty band on home, out of the way on forms).
 */
export function useFlowScene(scene: UniverseScene, durationMs: number = duration.scene): void {
  const universe = useUniverse()
  const { setScene } = universe
  useEffect(() => {
    composer.setScene = setScene
    composer.base = { scene, duration: durationMs }
    composer.baseDirty = true
    scheduleCompose()
    return () => {
      if (composer.base?.scene === scene) composer.base = null
    }
  }, [setScene, scene, durationMs])
}
