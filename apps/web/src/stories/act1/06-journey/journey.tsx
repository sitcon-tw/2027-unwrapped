import { act1Copy } from '@unwrapped/content/copy/act1'
import type { RepoJourneyVM, StoryProps } from '@unwrapped/model'
import { cubicBezier, m, useTransform } from 'motion/react'
import type { ReactNode } from 'react'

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

/** SVG user space: uniform scale with the 9:16 stage, so type sizes scale with it. */
const W = 1000
const H = 760
const TICKS_Y = 44
const ROW_TOP = 110
const ROW_H = 222
const NAME_DY = 0
const TRACK_DY = 96
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1)

const xOf = (fraction: number) => fraction * W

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

/** SVG text (or any SVG group) entering like any text. */
function Fade({ at, children }: { at: number; children: ReactNode }) {
  const s = useEnterExit({ at })
  return <m.g style={{ opacity: s.opacity, y: s.y }}>{children}</m.g>
}

/** Keep a label inside the axis: anchor at the edge it is close to. */
function anchorFor(x: number): 'start' | 'middle' | 'end' {
  if (x < 140) return 'start'
  if (x > W - 140) return 'end'
  return 'middle'
}

function Track({ repo, index }: { repo: RepoJourneyVM; index: number }) {
  const times = trackTimes(index)
  const top = ROW_TOP + index * ROW_H
  const y = top + TRACK_DY
  const x0 = xOf(yearFraction(repo.firstDay))
  const s0 = xOf(yearFraction(repo.streak.from))
  const s1 = Math.max(s0 + 4, xOf(yearFraction(repo.streak.to, true)))
  const peakX = xOf(monthCenter(repo.hottestMonth))
  const streak = streakText(repo)
  const streakMid = (s0 + s1) / 2
  return (
    <g data-track={index}>
      <Fade at={times.draw}>
        <text x={x0} y={top + NAME_DY} className="fill-cream text-5xl font-bold">
          {repoName(repo)}
        </text>
      </Fade>
      {/* Start day to year end: where it starts says when it started. */}
      <DrawnPath
        d={`M${x0} ${y}H${W}`}
        at={times.draw}
        length={T16.draw}
        className="stroke-celestial"
        strokeWidth={6}
      />
      <Fade at={times.peak}>
        <circle cx={peakX} cy={y} r={16} className="fill-cream" />
        {index === 0 ? (
          <text
            x={peakX}
            y={y - 26}
            textAnchor={anchorFor(peakX)}
            className="fill-cream text-4xl font-bold"
          >
            {act1Copy.journeyPeak.text}
          </text>
        ) : null}
      </Fade>
      {streak ? (
        <>
          <DrawnPath
            d={`M${s0} ${y}H${s1}`}
            at={times.streak}
            length={duration.enter}
            className="stroke-orbit"
            strokeWidth={20}
          />
          <Fade at={times.streak}>
            <text
              x={streakMid}
              y={y + 50}
              textAnchor={anchorFor(streakMid)}
              className="fill-cream-muted text-4xl font-bold tabular-nums"
            >
              {streak}
            </text>
          </Fade>
        </>
      ) : null}
    </g>
  )
}

/** 1.6 三個答案的旅程: the top three repos as tracks on a January–December axis. */
export function Journey({ vm, active }: StoryProps) {
  const j = journeyValue(vm)
  useTextDim(active, [ZONE_DIM.z1, ZONE_DIM.z2])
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
      z2={
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full overflow-visible"
          role="img"
          aria-label={act1Copy.journeyLabel.text}
        >
          <Fade at={T16.months}>
            {MONTHS.map((month) => (
              <text
                key={month}
                x={xOf(monthCenter(month))}
                y={TICKS_Y}
                textAnchor="middle"
                className="fill-cream-faint text-4xl tabular-nums"
              >
                {month}
              </text>
            ))}
          </Fade>
          {repos.map((repo, i) => (
            <Track key={`${i}-${repo.firstDay}`} repo={repo} index={i} />
          ))}
        </svg>
      }
    />
  )
}
