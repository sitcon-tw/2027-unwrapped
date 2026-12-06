import { act1Copy } from '@unwrapped/content/copy/act1'
import type { StoryProps } from '@unwrapped/model'
import { cubicBezier, m, useTransform } from 'motion/react'

import { Reveal, useLocalProgress, useStoryTimeline } from '@/motion'
import { StoryStage, useTextDim, ZONE_DIM } from '@/stories/common'
import { countUpDuration, duration, ease, stagger } from '@/styles/motion'

import {
  COUNT_FROM,
  repoShort,
  sparkPath,
  sparkPoints,
  T19,
  timeMachineValue,
  yearRows,
} from './model'

export const TIME_MACHINE_MS = 9500

const easeCount = cubicBezier(...ease.count)
const easeEnter = cubicBezier(...ease.enter)
const W = 1000
const H = 260
const PAD = 14

/** A year counting down from 2026 (no thousands separator: it is a year). */
function YearCount({ year }: { year: number }) {
  const { reducedMotion } = useStoryTimeline()
  const span = COUNT_FROM - year
  const t = useLocalProgress(T19.year, countUpDuration(Math.abs(span)))
  const text = useTransform(t, (p) =>
    String(reducedMotion ? year : Math.round(COUNT_FROM - span * easeCount(p))),
  )
  return (
    <span>
      <span className="sr-only">{year}</span>
      <m.span aria-hidden="true" className="tabular-nums">
        {text}
      </m.span>
    </span>
  )
}

/** The yearly contributions, drawn by pathLength; no captions (the shape is the story). */
function Sparkline({ byYear }: { byYear: { year: number; total: number }[] }) {
  const { reducedMotion } = useStoryTimeline()
  const t = useLocalProgress(T19.line, reducedMotion ? duration.crossfade : T19.lineDraw)
  const pathLength = useTransform(t, (v) => (reducedMotion ? 1 : easeEnter(v)))
  const opacity = useTransform(t, (v) => (reducedMotion ? v : v > 0 ? 1 : 0))
  const end = useTransform(t, (v) => (reducedMotion ? v : v >= 1 ? 1 : 0))
  const points = sparkPoints(byYear, W - 2 * PAD, H - 2 * PAD).map((p) => ({
    x: p.x + PAD,
    y: p.y + PAD,
  }))
  const last = points[points.length - 1]
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible" aria-hidden="true">
      <m.path
        d={sparkPath(points)}
        className="stroke-celestial"
        strokeWidth={8}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
        style={{ pathLength, opacity }}
      />
      {last ? (
        <m.circle cx={last.x} cy={last.y} r={14} className="fill-cream" style={{ opacity: end }} />
      ) : null}
    </svg>
  )
}

/** 1.9 時光機: the year of your first repo, and every year since as a line. */
export function TimeMachine({ vm, active }: StoryProps) {
  const t = timeMachineValue(vm)
  useTextDim(active, [ZONE_DIM.z1, ZONE_DIM.z2, ZONE_DIM.z3, ZONE_DIM.z4])
  if (!t) return null
  const rows = yearRows(t)
  return (
    <StoryStage
      z1={
        <Reveal at={T19.label} className="text-lg font-bold text-cream-muted">
          <h2>{act1Copy.timeMachineLabel.text}</h2>
        </Reveal>
      }
      z2={
        <div className="flex flex-col gap-4">
          <p>
            <Reveal
              inline
              at={T19.year}
              variant="hero"
              className="inline-block origin-left text-7xl font-black text-celestial"
            >
              <YearCount year={t.firstRepoYear} />
            </Reveal>
          </p>
          {t.byYear.length >= 2 ? (
            <div className="flex flex-col gap-1">
              <Reveal at={T19.line} className="text-xs font-bold text-cream-muted">
                <p>{act1Copy.timeMachineSparkLabel.text}</p>
              </Reveal>
              <Sparkline byYear={t.byYear} />
            </div>
          ) : null}
        </div>
      }
      z3={
        rows.length ? (
          <div className="flex flex-col gap-1">
            <Reveal at={T19.reposLabel} className="text-sm font-bold text-cream-muted">
              <h3>{act1Copy.timeMachineYears.text}</h3>
            </Reveal>
            <ol className="flex flex-col" data-year-repos>
              {rows.map((r, i) => (
                <li key={r.year}>
                  <Reveal
                    at={T19.repos + i * stagger.item}
                    className={
                      i === rows.length - 1
                        ? 'grid grid-cols-6 gap-2 text-base font-black text-celestial'
                        : 'grid grid-cols-6 gap-2 text-sm font-bold'
                    }
                  >
                    <span className="col-span-1 tabular-nums">{r.year}</span>
                    <span className="col-span-5 truncate">{repoShort(r.name)}</span>
                  </Reveal>
                </li>
              ))}
            </ol>
          </div>
        ) : null
      }
    />
  )
}
