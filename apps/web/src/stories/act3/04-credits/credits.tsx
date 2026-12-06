import { act3Copy } from '@unwrapped/content/copy/act3'
import type { StoryProps } from '@unwrapped/model'
import { AnimatePresence, m, useTransform } from 'motion/react'
import { type ReactNode, useEffect, useRef, useState } from 'react'

import { KineticText, Reveal, useLocalProgress, useStoryTimeline } from '@/motion'
import { StoryStage, useTextDim, ZONE_DIM } from '@/stories/common'
import { duration, offset, transition } from '@/styles/motion'
import { cn } from '@/ui'

import { usePregenerateCards } from '../common/pregen'
import {
  CREDITS_MS,
  EGG,
  EGG_TAPS,
  type EggStage,
  eggLines,
  markEggFound,
  pickCreditsClosing,
  T34,
} from './model'
import { useMorphSource } from './morph'

/** Twelve spots around the 42: one lights per tap (the 13th sets off the egg). Static classes. */
const RING = [
  'rotate-0',
  'rotate-30',
  'rotate-60',
  'rotate-90',
  'rotate-120',
  'rotate-150',
  'rotate-180',
  'rotate-210',
  'rotate-240',
  'rotate-270',
  'rotate-300',
  'rotate-330',
] as const

/** Without View Transitions the page fades out over its last moments (crossfade to cards). */
function FadeOut({ on, children }: { on: boolean; children: ReactNode }) {
  const t = useLocalProgress(CREDITS_MS - duration.crossfade, duration.crossfade)
  const opacity = useTransform(t, (v) => (on ? 1 - v : 1))
  return (
    <m.div className="absolute inset-0" style={{ opacity }}>
      {children}
    </m.div>
  )
}

/**
 * 3.4 片尾: Two-step closing — first a randomly chosen SITCON closing quote, then
 * "還有記得來 SITCON 2027！". A small 42 rides an orbit; thirteen taps show 6 × 7 = 42,
 * 6 + 7 = 13 and stop on 3 月 13 日. The story holds the player's clock while the egg plays,
 * so it runs on its own timers (only while active), and lets go 3s after the date appears.
 * Ends by morphing into the cards (the route navigates with cardsNavigation()).
 */
export function Credits({ active, hold }: StoryProps) {
  const { reducedMotion } = useStoryTimeline()
  const [closing] = useState(() => pickCreditsClosing())
  const [taps, setTaps] = useState(0)
  const [stage, setStage] = useState<EggStage | null>(null)
  const holdRef = useRef(hold)
  useEffect(() => {
    holdRef.current = hold
  })
  const morph = useMorphSource(active)
  useTextDim(active, [ZONE_DIM.z2, ZONE_DIM.z3])
  usePregenerateCards(active)

  // The egg's own clock: only while active; leaving the story drops it (the player releases).
  const started = stage !== null
  useEffect(() => {
    if (!active || !started) return
    holdRef.current?.(true)
    const timers = [
      window.setTimeout(() => setStage('add'), EGG.add),
      window.setTimeout(() => setStage('date'), EGG.date),
      window.setTimeout(() => holdRef.current?.(false), EGG.date + EGG.after),
    ]
    return () => timers.forEach((id) => window.clearTimeout(id))
  }, [active, started])

  const tap = () => {
    if (!active || started) return
    const next = taps + 1
    setTaps(next)
    if (next >= EGG_TAPS) {
      markEggFound()
      setStage('multiply')
    }
  }

  const fade = reducedMotion ? transition.crossfade : transition.enter
  return (
    <FadeOut on={!morph}>
      <StoryStage
        centerHero
        z2={
          <div className="grid w-full items-center">
            <m.div
              className="col-start-1 row-start-1 grid w-full items-center"
              animate={{ opacity: started ? 0 : 1 }}
              transition={reducedMotion ? transition.crossfade : transition.exit}
              aria-hidden={started}
            >
              <div
                className="col-start-1 row-start-1 flex flex-col items-center gap-4 text-center"
                data-credits-step="closing"
              >
                <Reveal at={T34.closing} exitAt={T34.closingExit}>
                  <p className="text-2xl leading-snug font-black text-cream">
                    <KineticText text={closing.lead} granularity="grapheme" at={T34.closing} />
                  </p>
                </Reveal>
                <Reveal
                  at={T34.closingBody}
                  exitAt={T34.closingExit}
                  className="text-base font-bold text-cream-muted"
                >
                  <p>{closing.body}</p>
                </Reveal>
              </div>
              <Reveal
                at={T34.invite}
                variant="hero"
                className="col-start-1 row-start-1 flex flex-col items-center text-center"
              >
                <p className="text-3xl font-black text-signal" data-credits-step="invite">
                  <KineticText
                    text={act3Copy.creditsInvite.text}
                    granularity="grapheme"
                    at={T34.invite}
                  />
                </p>
              </Reveal>
            </m.div>
            <AnimatePresence mode="wait">
              {stage ? (
                <m.div
                  key={stage}
                  className="col-start-1 row-start-1 flex flex-col items-center gap-2 text-center"
                  initial={{ opacity: 0, y: reducedMotion ? 0 : offset.enterY }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{
                    opacity: 0,
                    transition: reducedMotion ? transition.crossfade : transition.exit,
                  }}
                  transition={fade}
                  data-egg={stage}
                >
                  {eggLines(stage).map((line, i) => (
                    <p
                      key={line}
                      className={cn(
                        i === 0
                          ? 'text-5xl font-black tabular-nums'
                          : 'text-base font-bold text-cream-muted',
                        stage === 'date' && 'text-signal',
                      )}
                    >
                      {line}
                    </p>
                  ))}
                </m.div>
              ) : null}
            </AnimatePresence>
          </div>
        }
      >
        {/* Z3 right, on an orbit: the clue. 44px target, no count shown. */}
        <Reveal at={T34.clue} className="absolute top-66/100 right-12/100">
          <button
            type="button"
            aria-label={act3Copy.creditsClue.text}
            className="relative flex size-11 items-center justify-center rounded-full text-sm font-bold text-cream-faint focus-ring"
            onClick={tap}
            data-clue
          >
            <span aria-hidden="true">{act3Copy.creditsClue.text}</span>
            {RING.map((r, i) => (
              <span key={r} aria-hidden="true" className={cn('absolute inset-0', r)}>
                <m.span
                  className="absolute top-0 left-1/2 size-1 -translate-x-1/2 rounded-full bg-cream"
                  initial={false}
                  animate={{ opacity: taps > i ? 1 : 0 }}
                  transition={transition.press}
                  data-lit={taps > i || undefined}
                />
              </span>
            ))}
          </button>
        </Reveal>
        <div aria-live="polite" className="sr-only" data-egg-live>
          {active && stage ? eggLines(stage).join(' ') : ''}
        </div>
      </StoryStage>
    </FadeOut>
  )
}
