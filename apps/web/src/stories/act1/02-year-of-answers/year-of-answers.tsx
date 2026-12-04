import { act1Copy } from '@unwrapped/content/copy/act1'
import type { StoryProps } from '@unwrapped/model'
import { cubicBezier } from 'motion/react'

import { CountUp, countUpEnds, Reveal } from '@/motion'
import { StoryStage, useProgressEffect, useTextDim, ZONE_DIM } from '@/stories/common'
import { useStoryUniverse } from '@/stories/universe-context'
import { stagger } from '@/styles/motion'

import {
  commitCountWindow,
  countEase,
  LIT_FROM,
  linesChanged,
  T12,
  year42Text,
  yearValue,
} from './model'

export const YEAR_MS = 8000

const easeCount = cubicBezier(...countEase)

/** Particles lit at `ms`: 15% → 100% on the commit count-up's own curve. */
export function yearLit(ms: number, commits: number, reduced: boolean): number {
  if (reduced) return 1
  const { start, end } = commitCountWindow(commits)
  const t = Math.min(1, Math.max(0, (ms - start) / (end - start)))
  return LIT_FROM + (1 - LIT_FROM) * easeCount(t)
}

/** 1.2 一年份的答案: commits, active days, lines changed; the 42nd commit as a clue. */
export function YearOfAnswers({ vm, progress, active, reducedMotion }: StoryProps) {
  const universe = useStoryUniverse()
  const y = yearValue(vm)
  const commits = y?.commits ?? 0
  useTextDim(active, [ZONE_DIM.z2, ZONE_DIM.z3, ZONE_DIM.z4])

  // One commit, one particle: the universe lights in step with the number.
  useProgressEffect(progress, active && y !== null, (p) => {
    universe?.setLitRatio(yearLit(p * YEAR_MS, commits, reducedMotion))
  })

  if (!y) return null
  const hero = countUpEnds(commits, T12.hero)
  const days = y.source === 'git' ? y.activeDays : null
  const lines = linesChanged(y)
  const daysAt = hero.label
  const linesAt = days !== null ? daysAt + stagger.item : daysAt
  const clue = year42Text(y)

  return (
    <StoryStage
      z2={
        <p className="flex flex-col">
          <Reveal
            inline
            at={T12.hero}
            variant="hero"
            className="origin-left text-7xl font-black text-orbit"
          >
            <CountUp value={commits} at={T12.hero} />
          </Reveal>
          <Reveal inline at={hero.label} className="text-2xl font-bold">
            {act1Copy.yearCommitsUnit.text}
          </Reveal>
        </p>
      }
      z3={
        days !== null || lines !== null ? (
          <div className="grid grid-cols-2 gap-4">
            {days !== null ? (
              <Reveal at={daysAt} className="flex flex-col">
                <CountUp value={days} at={daysAt} className="text-3xl font-black" />
                <span className="text-base font-bold text-cream-muted">
                  {act1Copy.yearActiveDaysUnit.text}
                </span>
              </Reveal>
            ) : null}
            {lines !== null ? (
              <Reveal at={linesAt} className="flex flex-col">
                <CountUp value={lines} at={linesAt} className="text-3xl font-black" />
                <span className="text-base font-bold text-cream-muted">
                  {act1Copy.yearLinesUnit.text}
                </span>
              </Reveal>
            ) : null}
          </div>
        ) : null
      }
      z4={
        clue ? (
          <span className="opacity-40">
            <Reveal at={T12.clue} className="text-sm tabular-nums">
              <p>{clue}</p>
            </Reveal>
          </span>
        ) : null
      }
    />
  )
}
