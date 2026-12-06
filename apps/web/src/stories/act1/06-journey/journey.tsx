import { act1Copy } from '@unwrapped/content/copy/act1'
import type { RepoJourneyVM, StoryProps } from '@unwrapped/model'
import { cubicBezier, m, useTransform } from 'motion/react'
import type { CSSProperties, ReactNode } from 'react'

import { Reveal, useEnterExit, useLocalProgress, useStoryTimeline } from '@/motion'
import { StoryStage, useTextDim, ZONE_DIM } from '@/stories/common'
import { duration, ease } from '@/styles/motion'

import {
  journeyRepos,
  journeyValue,
  monthCenter,
  repoName,
  streakText,
  T16,
  trackTimes,
  yearFraction,
} from './model'

export const JOURNEY_MS = 9000

const easeEnter = cubicBezier(...ease.enter)

/** SVG user space for each track strip: 1000 units across the full year axis. */
const TRACK_W = 1000
const TRACK_H = 44
const TRACK_Y = TRACK_H / 2
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1)

const xOf = (fraction: number) => fraction * TRACK_W

/** A path drawn by pathLength over `length` ms from `at`; a crossfade under reduced motion. */
function DrawnPath({
  d,
  at,
  length,
  className,
  strokeWidth,
}: {
  d: string
  at: number
  length: number
  className: string
  strokeWidth: number
}) {
  const { reducedMotion } = useStoryTimeline()
  const t = useLocalProgress(at, reducedMotion ? duration.crossfade : length)
  const pathLength = useTransform(t, (v) => (reducedMotion ? 1 : easeEnter(v)))
  const opacity = useTransform(t, (v) => (reducedMotion ? v : v > 0 ? 1 : 0))
  return (
    <m.path
      d={d}
      className={className}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      fill="none"
      style={{ pathLength, opacity }}
    />
  )
}

/** SVG element entering like any text. */
function Fade({ at, children }: { at: number; children: ReactNode }) {
  const s = useEnterExit({ at })
  return <m.g style={{ opacity: s.opacity, y: s.y }}>{children}</m.g>
}

function Track({ repo, index }: { repo: RepoJourneyVM; index: number }) {
  const times = trackTimes(index)
  const name = repoName(repo)
  const startFrac = yearFraction(repo.firstDay)
  const x0 = Math.min(xOf(startFrac), TRACK_W - 12)
  const s0 = xOf(yearFraction(repo.streak.from))
  const s1 = Math.max(s0 + 12, xOf(yearFraction(repo.streak.to, true)))
  const peakFrac = Math.max(startFrac, monthCenter(repo.hottestMonth))
  const peakX = xOf(peakFrac)
  const streak = streakText(repo)
  const streakMidFrac = (s0 + s1) / (2 * TRACK_W)

  return (
    <div data-track={index} className="flex flex-col gap-1">
      {/* Start at x0 when room allows; spacer shrinks so late-year repos stay inside the stage. */}
      <Reveal at={times.draw} className="flex w-full items-baseline">
        <div
          aria-hidden="true"
          style={{ '--x': `${startFrac * 100}%` } as CSSProperties}
          className="shrink grow-0 basis-(--x)"
        />
        <span
          className="max-w-full min-w-0 shrink-0 truncate text-base leading-snug font-bold text-cream"
          title={name}
        >
          {name}
        </span>
      </Reveal>

      {index === 0 ? (
        <Reveal at={times.peak} className="relative h-4 w-full">
          <span
            style={{ '--x': `${peakFrac * 100}%` } as CSSProperties}
            className="absolute bottom-0 left-(--x) -translate-x-(--x) text-xs leading-none font-bold whitespace-nowrap text-cream"
          >
            {act1Copy.journeyPeak.text}
          </span>
        </Reveal>
      ) : null}

      {/* Start day to year end: where it starts says when it started. */}
      <svg
        viewBox={`0 0 ${TRACK_W} ${TRACK_H}`}
        className="block w-full overflow-visible"
        aria-hidden="true"
      >
        <DrawnPath
          d={`M${x0} ${TRACK_Y}H${TRACK_W}`}
          at={times.draw}
          length={T16.draw}
          className="stroke-celestial"
          strokeWidth={7}
        />
        {streak ? (
          <DrawnPath
            d={`M${s0} ${TRACK_Y}H${s1}`}
            at={times.streak}
            length={duration.enter}
            className="stroke-orbit"
            strokeWidth={20}
          />
        ) : null}
        <Fade at={times.peak}>
          <circle cx={peakX} cy={TRACK_Y} r={14} className="fill-cream" />
        </Fade>
      </svg>

      <div className="relative h-4 w-full">
        {streak ? (
          <Reveal at={times.streak} className="absolute inset-0">
            <span
              style={{ '--x': `${streakMidFrac * 100}%` } as CSSProperties}
              className="absolute top-0 left-(--x) -translate-x-(--x) text-xs leading-none font-bold whitespace-nowrap text-cream-muted tabular-nums"
            >
              {streak}
            </span>
          </Reveal>
        ) : null}
      </div>
    </div>
  )
}

/** 1.6 三個答案的旅程: the top three repos as tracks on a January–December axis. */
export function Journey({ vm, active }: StoryProps) {
  const j = journeyValue(vm)
  useTextDim(active, [ZONE_DIM.z1, ZONE_DIM.z2, ZONE_DIM.z3])
  if (!j) return null
  const repos = journeyRepos(j)
  return (
    <StoryStage
      z1={
        <div className="flex flex-col gap-1">
          <Reveal at={T16.label} className="text-lg font-bold text-cream-muted">
            <h2>{act1Copy.journeyLabel.text}</h2>
          </Reveal>
          <Reveal at={T16.label + 120} className="text-xs font-bold text-cream-faint">
            <p>{act1Copy.journeyLegend.text}</p>
          </Reveal>
        </div>
      }
    >
      {/* Z2–Z3: month axis and three repo tracks, with clear separation below Z1. */}
      <div
        className="absolute inset-x-8 top-26/100 flex h-52/100 flex-col justify-center gap-5"
        role="group"
        aria-label={act1Copy.journeyLabel.text}
      >
        <Reveal at={T16.months} className="relative h-4 w-full" aria-hidden="true">
          {MONTHS.map((month) => (
            <span
              key={month}
              style={{ '--x': `${monthCenter(month) * 100}%` } as CSSProperties}
              className="absolute top-0 left-(--x) -translate-x-1/2 text-xs leading-none font-medium text-cream-faint tabular-nums"
            >
              {month}
            </span>
          ))}
        </Reveal>
        <div className="flex flex-col gap-4">
          {repos.map((repo, i) => (
            <Track key={`${i}-${repo.firstDay}`} repo={repo} index={i} />
          ))}
        </div>
      </div>
    </StoryStage>
  )
}
