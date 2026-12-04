import { act1Copy } from '@unwrapped/content/copy/act1'
import type { CelebrityMatch, StoryProps } from '@unwrapped/model'
import { cubicBezier, m, type MotionValue, useTransform } from 'motion/react'
import { type ReactNode, useRef } from 'react'

import { Reveal, useEnterExit, useLocalProgress, useStoryTimeline } from '@/motion'
import { StoryStage, useProgressEffect, useTextDim, ZONE_DIM } from '@/stories/common'
import { useStoryUniverse } from '@/stories/universe-context'
import { duration, ease, scale, spring, springEase } from '@/styles/motion'

import {
  CELEBRATE_AT,
  celebrityValue,
  metaText,
  reasonTexts,
  similarityText,
  T110,
  topMatches,
} from './model'
import { celebrityScene } from './scene'

export const CELEBRITY_MS = 12000

const easeEnter = cubicBezier(...ease.enter)
const easeExit = cubicBezier(...ease.exit)
const celebrate = springEase(spring.celebrate)

/** Flip start for card `index` (0 = #1): #3 first, then #2, then #1. */
export const flipAt = (index: number) =>
  index === 0 ? T110.flip1 : index === 1 ? T110.flip2 : T110.flip3

/** How many cards have flipped by `ms` (stars light as their cards turn). */
export function flippedBy(ms: number, count: number): number {
  let n = 0
  for (let i = 0; i < count; i++) if (ms >= flipAt(i) + duration.flip / 2) n++
  return n
}

/**
 * A card flip on the compositor: the back narrows to nothing (scaleX 1 → 0),
 * then the front opens (0 → 1). Reduced motion: a crossfade of the two faces.
 */
function useFlip(at: number) {
  const { reducedMotion } = useStoryTimeline()
  const t = useLocalProgress(at, reducedMotion ? duration.crossfade : duration.flip)
  const backScale = useTransform(t, (v) => (reducedMotion ? 1 : Math.max(0, 1 - easeExit(v * 2))))
  const frontScale = useTransform(t, (v) =>
    reducedMotion ? 1 : v < 0.5 ? 0 : easeEnter((v - 0.5) * 2),
  )
  const backOpacity = useTransform(t, (v) => (reducedMotion ? 1 - v : v < 0.5 ? 1 : 0))
  const frontOpacity = useTransform(t, (v) => (reducedMotion ? v : v < 0.5 ? 0 : 1))
  return { backScale, frontScale, backOpacity, frontOpacity }
}

/** The back: a star chart, no words. */
function CardBack() {
  return (
    <div className="flex size-full items-center justify-center rounded-xl border border-celestial bg-navy-deep">
      <svg viewBox="0 0 100 140" className="size-3/4" aria-hidden="true">
        <path
          d="M20 30L48 22L74 44L58 78L30 96L52 118"
          className="stroke-celestial"
          strokeWidth={1.2}
          fill="none"
          opacity={0.7}
        />
        {[
          [20, 30],
          [48, 22],
          [74, 44],
          [58, 78],
          [30, 96],
          [52, 118],
        ].map(([cx, cy], i) => (
          <circle key={i} cx={cx} cy={cy} r={i === 2 ? 4 : 2.5} className="fill-cream" />
        ))}
      </svg>
    </div>
  )
}

function Faces({
  flip,
  back,
  front,
}: {
  flip: ReturnType<typeof useFlip>
  back: ReactNode
  front: ReactNode
}) {
  return (
    <div className="relative size-full">
      <m.div
        className="absolute inset-0"
        style={{ scaleX: flip.backScale, opacity: flip.backOpacity }}
      >
        {back}
      </m.div>
      <m.div
        className="absolute inset-0"
        style={{ scaleX: flip.frontScale, opacity: flip.frontOpacity }}
      >
        {front}
      </m.div>
    </div>
  )
}

/** #2 and #3: smaller, at the sides; they step back when #1 turns over. */
function SideCard({ match, index }: { match: CelebrityMatch; index: number }) {
  const { reducedMotion } = useStoryTimeline()
  const enter = useEnterExit({ at: T110.backs + (3 - index) * 60, variant: 'hero' })
  const flip = useFlip(flipAt(index))
  const recede = useLocalProgress(T110.flip1, reducedMotion ? duration.crossfade : duration.exit)
  const opacity = useTransform(() => enter.opacity.get() * (1 - 0.4 * recede.get()))
  const s = useTransform(() => enter.scale.get() * (reducedMotion ? 1 : 1 - 0.08 * recede.get()))
  return (
    <m.div
      className={
        index === 1
          ? 'absolute top-0 right-0 h-1/2 w-5/12 rotate-6'
          : 'absolute top-0 left-0 h-1/2 w-5/12 -rotate-6'
      }
      style={{ opacity, scale: s, y: enter.y }}
      data-card={index + 1}
    >
      <Faces
        flip={flip}
        back={<CardBack />}
        front={
          <div className="flex size-full flex-col justify-between gap-1 rounded-xl border border-cream-line bg-navy-deep p-3">
            <div className="flex flex-col gap-1">
              <p className="text-base leading-tight font-black break-words">{match.name}</p>
              <p className="text-xs leading-tight text-cream-muted">{metaText(match)}</p>
            </div>
            <p className="text-2xl font-black text-celestial tabular-nums">
              {similarityText(match)}
            </p>
          </div>
        }
      />
    </m.div>
  )
}

/** #1: in the middle, in front; after its flip it springs up with overshoot (identity reveal). */
function TopCard({ match }: { match: CelebrityMatch }) {
  const { reducedMotion } = useStoryTimeline()
  const enter = useEnterExit({ at: T110.backs, variant: 'hero' })
  const flip = useFlip(T110.flip1)
  const pop = useLocalProgress(CELEBRATE_AT, reducedMotion ? 0 : duration.enterHero)
  // Front opens at scale.celebrateFrom and springs to 1 (≈9% overshoot); the
  // jump happens at the flip's midpoint, where the card has no width.
  const s: MotionValue<number> = useTransform(() => {
    const e = enter.scale.get()
    const v = pop.get()
    if (reducedMotion) return e
    const opened = flip.frontScale.get() > 0
    return opened ? scale.celebrateFrom + (1 - scale.celebrateFrom) * celebrate(v) : e
  })
  const reasons = reasonTexts(match)
  return (
    <m.div
      className="absolute inset-x-4 top-1/4 bottom-0"
      style={{ opacity: enter.opacity, y: enter.y, scale: s }}
      data-card="1"
    >
      <Faces
        flip={flip}
        back={<CardBack />}
        front={
          <div className="flex size-full flex-col gap-3 rounded-xl border-2 border-celestial bg-navy-deep p-5">
            <div className="flex flex-col gap-1">
              <h3 className="text-3xl leading-tight font-black">{match.name}</h3>
              <p className="text-sm text-cream-muted">{metaText(match)}</p>
            </div>
            <p className="flex items-baseline gap-2">
              <span className="text-4xl font-black text-celestial tabular-nums">
                {similarityText(match)}
              </span>
              <span className="text-sm font-bold text-cream-muted">
                {act1Copy.celebSimilarity.text}
              </span>
            </p>
            {reasons.length > 0 ? (
              <ul className="flex flex-wrap gap-2">
                {reasons.map((r) => (
                  <li
                    key={r}
                    className="rounded-full border border-celestial px-3 py-1 text-sm font-bold"
                  >
                    {r}
                  </li>
                ))}
              </ul>
            ) : null}
            <p className="text-sm leading-snug text-cream-muted">{match.anecdote}</p>
          </div>
        }
      />
    </m.div>
  )
}

/** 1.10 最像你的名人: three cards face down, turned over #3, #2, then #1. */
export function Celebrity({ vm, progress, active }: StoryProps) {
  const universe = useStoryUniverse()
  const c = celebrityValue(vm)
  const matches = c ? topMatches(c) : []
  useTextDim(active, [ZONE_DIM.z1, ZONE_DIM.z2, ZONE_DIM.z3, ZONE_DIM.z4])

  // Each star lights as its card turns over (on the engine's clock).
  const lit = useRef<number | null>(null)
  useProgressEffect(progress, active && c !== null && universe !== null, (p) => {
    const n = flippedBy(p * CELEBRITY_MS, matches.length)
    if (lit.current === n || !universe) return
    if (lit.current !== null || n > 0) {
      universe.setScene(celebrityScene(vm, n), { duration: duration.flip })
    }
    lit.current = n
  })

  const [top, second, third] = matches
  if (!c || !top) return null
  return (
    <StoryStage
      z1={
        <Reveal at={T110.label} className="text-lg font-bold text-cream-muted">
          <h2>{act1Copy.celebLabel.text}</h2>
        </Reveal>
      }
      z4={
        <Reveal at={T110.disclaimer} className="text-sm text-cream-muted">
          <p>{act1Copy.celebDisclaimer.text}</p>
        </Reveal>
      }
    >
      {/* Z2–Z3: the fan of cards (#1 in front). */}
      <div className="absolute inset-x-8 top-24/100 h-54/100">
        {third ? <SideCard match={third} index={2} /> : null}
        {second ? <SideCard match={second} index={1} /> : null}
        <TopCard match={top} />
      </div>
    </StoryStage>
  )
}
