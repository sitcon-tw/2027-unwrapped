import { act1Copy } from '@unwrapped/content/copy/act1'
import type { StoryProps } from '@unwrapped/model'
import { cubicBezier, m, useTransform } from 'motion/react'

import { Reveal, useLocalProgress, useStoryTimeline } from '@/motion'
import { StoryStage, useTextDim, ZONE_DIM } from '@/stories/common'
import { countUpDuration, ease, stagger } from '@/styles/motion'

import { COUNT_FROM, culpritText, T14, techAgeValue, yearCountEnds } from './model'

export const TECH_AGE_MS = 7000

const easeCount = cubicBezier(...ease.count)
const kicker = 'text-lg font-bold text-cream-muted'

/** A year counting down from 2026 (no thousands separator: it is a year). */
function YearCount({ year }: { year: number }) {
  const { reducedMotion } = useStoryTimeline()
  const span = COUNT_FROM - year
  const t = useLocalProgress(T14.year, countUpDuration(Math.abs(span)))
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

/** 1.4 技術年齡: the weighted birth year of your stack, and the two oldest culprits. */
export function TechAge({ vm, active }: StoryProps) {
  const t = techAgeValue(vm)
  useTextDim(active, [ZONE_DIM.z1, ZONE_DIM.z2, ZONE_DIM.z3])
  if (!t) return null
  const ends = yearCountEnds(t.birthYear)
  return (
    <StoryStage
      z1={
        <Reveal at={T14.label} className={kicker}>
          <h2>{act1Copy.techAgeLabel.text}</h2>
        </Reveal>
      }
      z2={
        <p className="flex items-baseline gap-2">
          <Reveal
            inline
            at={T14.year}
            variant="hero"
            className="origin-left text-6xl font-black text-celestial"
          >
            <YearCount year={t.birthYear} />
          </Reveal>
          <Reveal inline at={ends.label} className="shrink-0 text-3xl font-black whitespace-nowrap">
            {act1Copy.techAgeUnit.text}
          </Reveal>
        </p>
      }
      z3={
        <div className="flex flex-col gap-3">
          <Reveal at={ends.label} className={kicker}>
            <h3>{act1Copy.techAgeCulprits.text}</h3>
          </Reveal>
          <ul className="flex flex-wrap gap-2">
            {t.culprits.map((c, i) => (
              <li key={c.name}>
                <Reveal
                  inline
                  at={ends.label + (i + 1) * stagger.item}
                  className="inline-block rounded-full border border-celestial px-4 py-1 text-lg font-bold tabular-nums"
                >
                  {culpritText(c)}
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      }
    />
  )
}
