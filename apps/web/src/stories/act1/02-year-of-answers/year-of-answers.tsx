import { act1Copy } from '@unwrapped/content/copy/act1'
import type { MonthGuessVM, StoryProps } from '@unwrapped/model'
import { cubicBezier, m, useTransform } from 'motion/react'

import { Reveal, useLocalProgress, useStoryTimeline } from '@/motion'
import { StoryStage, useTextDim, ZONE_DIM } from '@/stories/common'
import { duration, ease } from '@/styles/motion'

import { barAt, barScale, T12, totalsText, trendText, yearValue } from './model'

export const YEAR_MS = 8000

const easeEnter = cubicBezier(...ease.enter)

/** One month: a bar that grows from the baseline, the peak in the bright colour. */
function Bar({ curve, i }: { curve: MonthGuessVM; i: number }) {
  const { reducedMotion } = useStoryTimeline()
  const grow = useLocalProgress(barAt(i), reducedMotion ? 0 : duration.enter)
  const target = Math.max(0.02, barScale(curve, i))
  const scaleY = useTransform(grow, (v) => (reducedMotion ? target : target * easeEnter(v)))
  const peak = i + 1 === curve.peak
  return (
    <li className="flex h-full flex-1 flex-col items-center justify-end gap-1">
      <m.span
        aria-hidden="true"
        className={
          peak
            ? 'w-full flex-1 origin-bottom rounded-t-sm bg-celestial'
            : 'w-full flex-1 origin-bottom rounded-t-sm bg-orbit'
        }
        style={{ scaleY }}
      />
      <span
        className={
          peak
            ? 'text-xs font-black text-celestial tabular-nums'
            : 'text-xs text-cream-muted tabular-nums'
        }
      >
        {i + 1}
      </span>
    </li>
  )
}

/** 1.2b 你的一年: the twelve months as bars, the shape of the year, then the quiet totals. */
export function YearOfAnswers({ vm, active }: StoryProps) {
  const y = yearValue(vm)
  useTextDim(active, [ZONE_DIM.z1, ZONE_DIM.z2, ZONE_DIM.z3])
  if (!y) return null
  const curve = y.curve
  const trend = trendText(y)
  const unitLabel = curve
    ? curve.unit === 'lines'
      ? act1Copy.curveUnitLines.text
      : act1Copy.curveUnitContrib.text
    : null
  return (
    <StoryStage
      z1={
        <div className="flex flex-col gap-1">
          <Reveal at={T12.label} className="text-2xl font-black">
            <h2>{act1Copy.curveLabel.text}</h2>
          </Reveal>
          {unitLabel ? (
            <Reveal at={T12.label + 120} className="text-sm font-bold text-cream-muted">
              <p>{unitLabel}</p>
            </Reveal>
          ) : null}
        </div>
      }
      z2={
        curve ? (
          <ol className="flex h-full items-end gap-1 pt-4 pb-2" data-year-bars aria-hidden="true">
            {curve.months.map((_, i) => (
              <Bar key={i} curve={curve} i={i} />
            ))}
          </ol>
        ) : null
      }
      z3={
        <div className="flex flex-col gap-2">
          {trend ? (
            <Reveal at={T12.trend}>
              <p className="text-xl font-black">{trend}</p>
            </Reveal>
          ) : null}
          <Reveal at={T12.totals}>
            <p className="text-base text-cream-muted tabular-nums" data-year-totals>
              {totalsText(y)}
            </p>
          </Reveal>
        </div>
      }
    />
  )
}
