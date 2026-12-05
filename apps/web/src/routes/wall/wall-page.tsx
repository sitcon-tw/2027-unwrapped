// O1 問題牆投影 /wall (storyboard §O1), projected at the venue on 3/13, 1920×1080 full screen.
// Only the questions and the SITCON mark are on screen: no other text, no error text. The
// newest question gathers out of the black hole in the middle; after its time it shrinks onto
// the orbits, where the last 12 drift slowly. Anti burn-in: the foreground shifts by up to 8px
// every 60 s (ease.move).

import type { UniverseScene } from '@unwrapped/model'
import { optinCopy } from '@unwrapped/content/copy/optin'
import {
  animate,
  AnimatePresence,
  m,
  type MotionValue,
  useMotionValue,
  useTransform,
} from 'motion/react'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react'

import { call } from '@/api/client'
import { getApi, isBackendUsable, whenBackendReady } from '@/api/backend'
import { useReducedMotion } from '@/app'
import { store } from '@/data/store'
import { useFlowScene } from '@/flow/ui'
import { ACT_PALETTE } from '@/stories/common/scene'
import { duration, ease, seconds } from '@/styles/motion'
import type { DimRect } from '@/universe'
import { useUniverse } from '@/universe/host'

import {
  connectWall,
  EMPTY_WALL,
  HERO_BUSY_MS,
  HERO_MS,
  type WallQuestion,
  wallReducer,
} from './feed'
import { GATHER_MS, ParticleText } from './particle-text'
import { fitWithoutOrphan, HERO_CLASSES, ORBIT_CLASSES } from './wrap'

/** Act 3's universe, the black hole in the middle of the screen (storyboard O1). */
export const WALL_SCENE: UniverseScene = {
  camera: { center: { x: 0, y: 0 }, zoom: 1, rotation: 0 },
  nebula: [
    { center: { x: 0, y: 0 }, radius: 0.9, intensity: 0.75, color: 'lavender' },
    { center: { x: -1.2, y: 0.3 }, radius: 0.6, intensity: 0.45, color: 'signal' },
    { center: { x: 1.3, y: -0.4 }, radius: 0.6, intensity: 0.4, color: 'orbit' },
  ],
  planets: [],
  orbits: { count: 3, tilt: 66 },
  blackHole: { center: { x: 0, y: 0 }, radius: 0.3 },
  particles: 1400,
  litRatio: 1,
  focus: { target: 'overview' },
  vortexSpeed: 0.6,
  palette: ACT_PALETTE[3],
  seed: 3132027,
  mark042: { orbit: 1, angle: 42 },
}

/** Anti burn-in (storyboard O1). */
export const SHIFT_EVERY_MS = 60_000
export const SHIFT_PX = 8
/** One turn of the orbits, in ms: slow enough to read while it moves. */
const ORBIT_TURN_MS = 15 * 60_000

/** The SITCON mark, bottom right. Hook: draw the KV LOGO SVG here once it is in the repo. */
export function WallMark() {
  return (
    <p
      data-wall-mark
      className="absolute right-12 bottom-10 text-3xl font-black tracking-wide text-cream"
    >
      {optinCopy.wallMark.text}
    </p>
  )
}

function useViewport() {
  const [size, setSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }))
  useEffect(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return size
}

/** An orbit question's text at the largest size without an orphaned last line. */
function OrbitText({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null)
  const [size, setSize] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setSize(fitWithoutOrphan(el, ORBIT_CLASSES))
    let live = true
    void document.fonts?.ready.then(() => {
      if (live && ref.current) setSize(fitWithoutOrphan(ref.current, ORBIT_CLASSES))
    })
    return () => {
      live = false
    }
  }, [text])
  return (
    <p ref={ref} data-wall-orbit-text className={ORBIT_CLASSES[size]}>
      {text}
    </p>
  )
}

function OrbitQuestion({
  question,
  slot,
  spin,
  rx,
  ry,
}: {
  question: WallQuestion
  slot: number
  spin: MotionValue<number>
  rx: number
  ry: number
}) {
  // 12 slots around the ellipse; the whole ring turns with `spin`.
  const base = slot * 30 + 15
  const x = useTransform(spin, (s) => rx * Math.cos(((base + s) * Math.PI) / 180))
  const y = useTransform(spin, (s) => ry * Math.sin(((base + s) * Math.PI) / 180))
  return (
    <m.div
      data-wall-orbit={question.id}
      className="absolute top-1/2 left-1/2 w-80 -translate-x-1/2 -translate-y-1/2"
      style={{ x, y }}
    >
      <m.div
        initial={{ opacity: 0, scale: 1.6 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{
          opacity: 0,
          transition: { duration: seconds(duration.exit), ease: [...ease.exit] },
        }}
        transition={{ duration: seconds(duration.scene), ease: [...ease.move] }}
      >
        <OrbitText text={question.text} />
      </m.div>
    </m.div>
  )
}

/** The hero in the middle. On exit: a retracted one fades, one whose time is up shrinks away. */
function Hero({
  question,
  reduced,
  gone,
  onLayout,
}: {
  question: WallQuestion
  reduced: boolean
  gone: readonly string[]
  onLayout: (box: DOMRect) => void
}) {
  return (
    <m.div
      data-wall-hero={question.id}
      className="w-3/5"
      exit={
        gone.includes(question.id) || reduced
          ? { opacity: 0, transition: { duration: seconds(duration.exit), ease: [...ease.exit] } }
          : {
              opacity: 0,
              scale: 0.3,
              transition: { duration: seconds(duration.scene), ease: [...ease.move] },
            }
      }
    >
      <ParticleText
        id={question.id}
        text={question.text}
        reduced={reduced}
        classes={HERO_CLASSES}
        onLayout={onLayout}
      />
    </m.div>
  )
}

export function WallPage() {
  const reduced = useReducedMotion()
  const [state, dispatch] = useReducer(wallReducer, EMPTY_WALL)
  const scene = useMemo(() => WALL_SCENE, [])
  useFlowScene(scene, duration.actScene)
  const { w, h } = useViewport()

  // The universe dims itself under the hero (the picture under text dims, PLAN-impl §2.3).
  // The feather of a dim rect is 0.035 of the frame, so the rect reaches that far past the box.
  const { setDimRects, ready } = useUniverse()
  const [heroBox, setHeroBox] = useState<DimRect | null>(null)
  const heroLayout = useCallback((box: DOMRect) => {
    const pad = 0.045
    const vw = window.innerWidth
    const vh = window.innerHeight
    setHeroBox({
      x: Math.max(0, box.left / vw - pad),
      y: Math.max(0, box.top / vh - pad),
      width: Math.min(1, box.width / vw + 2 * pad),
      height: Math.min(1, box.height / vh + 2 * pad),
      strength: 1,
    })
  }, [])
  const hasHero = state.hero !== null
  // Applied again once the renderer exists: before that the host drops the call.
  useEffect(() => {
    setDimRects(hasHero && heroBox ? [heroBox] : [])
  }, [hasHero, heroBox, ready, setDimRects])
  useEffect(() => () => setDimRects([]), [setDimRects])

  // Connect once the backend is known; reconnects are connectWall's job.
  useEffect(() => {
    let stop: (() => void) | null = null
    let live = true
    void whenBackendReady().then(() => {
      const b = store.getState().backend
      const api = getApi()
      if (!live || !api || !isBackendUsable(b) || b.base === null) return
      stop = connectWall({
        base: b.base,
        dispatch,
        fetchApproved: async () =>
          (await call(api.GET('/v1/questions/approved', { params: { query: { limit: 50 } } })))
            .items,
      })
    })
    return () => {
      live = false
      stop?.()
    }
  }, [])

  // The hero's time in the middle, counted from when it started to gather: HERO_BUSY_MS when
  // others are waiting by then, else HERO_MS. With nobody in the middle, the next one goes.
  const heroId = state.hero?.id ?? null
  const waiting = state.queue.length
  useEffect(() => {
    if (heroId === null && waiting > 0) dispatch({ type: 'advance' })
  }, [heroId, waiting])
  useEffect(() => {
    if (heroId === null) return
    const busy = setTimeout(
      () => dispatch({ type: 'advance', onlyIfWaiting: true }),
      GATHER_MS + HERO_BUSY_MS,
    )
    const done = setTimeout(() => dispatch({ type: 'advance' }), GATHER_MS + HERO_MS)
    return () => {
      clearTimeout(busy)
      clearTimeout(done)
    }
  }, [heroId])

  // Orbits turn slowly; frozen under reduced motion.
  const spin = useMotionValue(0)
  useEffect(() => {
    if (reduced) return
    const controls = animate(spin, [0, 360], {
      duration: seconds(ORBIT_TURN_MS),
      ease: 'linear',
      repeat: Infinity,
    })
    return () => controls.stop()
  }, [reduced, spin])

  // Anti burn-in shift.
  const shiftX = useMotionValue(0)
  const shiftY = useMotionValue(0)
  useEffect(() => {
    const timer = setInterval(() => {
      const to = () => Math.round((Math.random() * 2 - 1) * SHIFT_PX)
      const opts = { duration: seconds(duration.actScene), ease: [...ease.move] } as const
      void animate(shiftX, to(), opts)
      void animate(shiftY, to(), opts)
    }, SHIFT_EVERY_MS)
    return () => clearInterval(timer)
  }, [shiftX, shiftY])

  return (
    <main data-route="wall" className="fixed inset-0 cursor-none overflow-hidden select-none">
      <m.div className="absolute inset-0" style={{ x: shiftX, y: shiftY }}>
        <AnimatePresence>
          {state.orbit.map((q, i) => (
            <OrbitQuestion key={q.id} question={q} slot={i} spin={spin} rx={w * 0.4} ry={h * 0.4} />
          ))}
        </AnimatePresence>

        <div className="absolute inset-0 flex items-center justify-center">
          <AnimatePresence>
            {state.hero && (
              <Hero
                key={state.hero.id}
                question={state.hero}
                reduced={reduced}
                gone={state.gone}
                onLayout={heroLayout}
              />
            )}
          </AnimatePresence>
        </div>

        <WallMark />
      </m.div>
    </main>
  )
}
