import { animate, AnimatePresence, m, useMotionValue, useTransform } from 'motion/react'
import { useEffect, useState } from 'react'

import { useReducedMotion } from '@/app'
import {
  countUpDuration,
  countUpTransition,
  duration,
  exitY,
  offset,
  scale,
  seconds,
  spring,
  springEase,
  stagger,
  timing,
  transition,
} from '@/styles/motion'
import { Button } from '@/ui'

import { LabCaption, LabSection } from './section'

const PAGES = [
  ['Commits in orbit', 'across 42 repos', 'all through 2027'],
  ['Three acts', 'one universe', 'no empty frame'],
]

/**
 * §7 page turn: the old page exits (exit, ease.exit, exitY) while the new
 * page's first line starts at firstEnter, 100ms before the exit ends; lines
 * then follow at stagger.line. popLayout lets both overlap.
 */
function PageTurnDemo({ run }: { run: number }) {
  const reduced = useReducedMotion()
  const lines = PAGES[run % PAGES.length] ?? []
  return (
    <div className="relative min-h-28">
      <AnimatePresence mode="popLayout" initial={false}>
        <m.div key={run} className="flex flex-col gap-1">
          {lines.map((line, i) => (
            <m.p
              key={line}
              className="text-2xl font-black"
              initial={{ opacity: 0, y: reduced ? 0 : offset.enterY }}
              animate={{
                opacity: 1,
                y: 0,
                transition: reduced
                  ? transition.crossfade
                  : { ...transition.enter, delay: seconds(timing.firstEnter + i * stagger.line) },
              }}
              exit={{
                opacity: 0,
                y: reduced ? 0 : exitY(1),
                transition: reduced ? transition.crossfade : transition.exit,
              }}
            >
              {line}
            </m.p>
          ))}
        </m.div>
      </AnimatePresence>
    </div>
  )
}

/** §4 count-up: formula duration, ease.count; the label follows 120ms after it settles. */
function CountDemo({ run }: { run: number }) {
  const reduced = useReducedMotion()
  const target = 1337
  const value = useMotionValue(0)
  const text = useTransform(value, (v) => Math.round(v).toLocaleString('en-US'))
  useEffect(() => {
    if (reduced) {
      value.set(target)
      return
    }
    value.set(0)
    const controls = animate(value, target, countUpTransition(target))
    return () => controls.stop()
  }, [run, reduced, value])
  return (
    <div className="flex items-baseline gap-3">
      <m.span className="text-6xl font-black tabular-nums">{text}</m.span>
      <m.span
        key={run}
        className="text-lg font-bold text-cream-muted"
        initial={{ opacity: 0, y: reduced ? 0 : offset.enterY }}
        animate={{
          opacity: 1,
          y: 0,
          transition: reduced
            ? { ...transition.crossfade, delay: 0 }
            : {
                ...transition.enter,
                delay: seconds(countUpDuration(target) + timing.labelAfterSettle),
              },
        }}
      >
        commits
      </m.span>
    </div>
  )
}

/** §3 the only overshoot: celebrateFrom → 1 on spring.celebrate. */
function CelebrateDemo({ run }: { run: number }) {
  const reduced = useReducedMotion()
  return (
    <m.span
      key={run}
      className="inline-block type-display text-5xl text-signal"
      initial={{ opacity: 0, scale: reduced ? 1 : scale.celebrateFrom }}
      animate={{
        opacity: 1,
        scale: 1,
        transition: reduced ? transition.crossfade : spring.celebrate,
      }}
    >
      ENTJ
    </m.span>
  )
}

const calmEase = springEase(spring.calm)
const celebrateEase = springEase(spring.celebrate)

/**
 * §3 springs bound to the engine's progress: a linear 0 → 1 progress value
 * drives x through springEase(), so pausing progress would freeze the spring.
 */
function ProgressSpringDemo({ run }: { run: number }) {
  const progress = useMotionValue(0)
  const calmX = useTransform(progress, [0, 1], ['-100%', '0%'], { ease: calmEase })
  const celebrateX = useTransform(progress, [0, 1], ['-100%', '0%'], { ease: celebrateEase })
  useEffect(() => {
    progress.set(0)
    const controls = animate(progress, 1, { duration: seconds(duration.enterHero), ease: 'linear' })
    return () => controls.stop()
  }, [run, progress])
  return (
    <div className="flex flex-col gap-3">
      <div className="h-4 w-full pr-12">
        <m.div className="flex h-4 w-full justify-end" style={{ x: calmX }}>
          <span className="size-4 rounded-full bg-celestial" />
        </m.div>
      </div>
      <div className="h-4 w-full pr-12">
        <m.div className="flex h-4 w-full justify-end" style={{ x: celebrateX }}>
          <span className="size-4 rounded-full bg-signal" />
        </m.div>
      </div>
    </div>
  )
}

export function MotionDemo() {
  const [run, setRun] = useState(0)
  return (
    <LabSection id="lab-motion-demo" title="Motion grammar">
      <div className="flex flex-col gap-6" data-testid="motion-demo">
        <LabCaption>
          Page turn · exit {duration.exit}ms · first enter at {timing.firstEnter}ms
        </LabCaption>
        <PageTurnDemo run={run} />
        <LabCaption>Count-up · {Math.round(countUpDuration(1337))}ms · ease count</LabCaption>
        <CountDemo run={run} />
        <LabCaption>Celebrate spring</LabCaption>
        <CelebrateDemo run={run} />
        <LabCaption>springEase on progress · calm / celebrate</LabCaption>
        <ProgressSpringDemo run={run} />
        <Button onClick={() => setRun((n) => n + 1)}>Replay</Button>
      </div>
    </LabSection>
  )
}
