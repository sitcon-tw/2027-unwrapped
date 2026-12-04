import { distance, spring, stagger, transition } from '@/styles/motion'
import { animate, AnimatePresence, m, useMotionValue, useTransform } from 'motion/react'
import { useEffect, useState } from 'react'

import { useReducedMotion } from '@/app'
import { Button } from '@/ui'

import { LabCaption, LabSection } from './section'

const LINES = ['Commits in orbit', 'across 42 repos', 'all through 2027']

/** Lines rise y 24 → 0 with a 50ms stagger; exit is faster and reversed. */
function RevealDemo({ run }: { run: number }) {
  const reduced = useReducedMotion()
  return (
    <div className="flex min-h-28 flex-col gap-1" aria-live="off">
      <AnimatePresence mode="wait">
        <m.div key={run} className="flex flex-col gap-1">
          {LINES.map((line, i) => (
            <m.p
              key={line}
              className="text-2xl font-black"
              initial={{ opacity: 0, y: reduced ? 0 : distance.rise }}
              animate={{
                opacity: 1,
                y: 0,
                transition: { ...transition.reveal, delay: (i * stagger.line) / 1000 },
              }}
              exit={{ opacity: 0, y: reduced ? 0 : -distance.nudge, transition: transition.exit }}
            >
              {line}
            </m.p>
          ))}
        </m.div>
      </AnimatePresence>
    </div>
  )
}

/** Count-up with tabular numbers; reduced motion jumps straight to the value. */
function CountDemo({ run }: { run: number }) {
  const reduced = useReducedMotion()
  const value = useMotionValue(0)
  const rounded = useTransform(value, (v) => Math.round(v).toLocaleString('en-US'))
  useEffect(() => {
    value.set(0)
    if (reduced) {
      value.set(1337)
      return
    }
    const controls = animate(value, 1337, transition.count)
    return () => controls.stop()
  }, [run, reduced, value])
  return <m.span className="text-6xl font-black tabular-nums">{rounded}</m.span>
}

/** The only overshooting spring: celebratory reveals. */
function CelebrateDemo({ run }: { run: number }) {
  return (
    <m.span
      key={run}
      className="inline-block type-display text-5xl text-signal"
      initial={{ opacity: 0, scale: 0.6 }}
      animate={{ opacity: 1, scale: 1, transition: spring.celebrate }}
    >
      ENTJ
    </m.span>
  )
}

export function MotionDemo() {
  const [run, setRun] = useState(0)
  return (
    <LabSection id="lab-motion-demo" title="Motion grammar">
      <div className="flex flex-col gap-6" data-testid="motion-demo">
        <LabCaption>Reveal · stagger {stagger.line}ms</LabCaption>
        <RevealDemo run={run} />
        <LabCaption>Count-up · ease enter</LabCaption>
        <CountDemo run={run} />
        <LabCaption>Celebrate spring</LabCaption>
        <CelebrateDemo run={run} />
        <Button onClick={() => setRun((n) => n + 1)}>Replay</Button>
      </div>
    </LabSection>
  )
}
