import { act2Copy } from '@unwrapped/content/copy/act2'
import type { StoryProps } from '@unwrapped/model'

import { CountUp, countUpEnds, Reveal } from '@/motion'
import { Headline, StoryStage, useTextDim, ZONE_DIM } from '@/stories/common'
import { useSceneBeat } from '@/stories/common/use-scene-beat'

import { DrawnPath, Fade, polar } from '../common'
import {
  ANGER_MS,
  angerValue,
  hourDensity,
  inPeak,
  loopText,
  peakText,
  QUOTE_END,
  quoteText,
  saidText,
  T22,
  topReason,
  warmthText,
} from './model'
import { angerScene, angerTopDown } from './scene'

const RING = 300
/** Dots per hour at the busiest hour; the density is the picture. */
const MAX_DOTS = 4

/** 24-hour clock ring: each hour a short column of dots, as dense as the anger then. */
function HourRing({ density, peak }: { density: number[]; peak: (h: number) => boolean }) {
  const end = T22.ring + T22.ringDraw
  return (
    <svg viewBox="-400 -400 800 800" className="h-full" aria-hidden="true">
      <DrawnPath
        d={`M0 ${-RING}A${RING} ${RING} 0 1 1 0 ${RING}A${RING} ${RING} 0 1 1 0 ${-RING}`}
        at={T22.ring}
        length={T22.ringDraw}
        className="stroke-cream-faint"
        strokeWidth={4}
      />
      {density.map((d, h) => {
        const n = Math.round(d * MAX_DOTS)
        return (
          <Fade key={h} at={T22.ring + (h / 24) * T22.ringDraw}>
            {Array.from({ length: n }, (_, k) => {
              const [x, y] = polar(RING + 30 + k * 22, (h + 0.5) / 24)
              return (
                <circle
                  key={k}
                  cx={x}
                  cy={y}
                  r={8}
                  className={peak(h) ? 'fill-lavender' : 'fill-cream-faint'}
                />
              )
            })}
          </Fade>
        )
      })}
      <Fade at={end}>
        {[0, 6, 12, 18].map((h) => {
          // The ring is drawn about 150 px tall: 88 units of type read at roughly 16 px.
          const [x, y] = polar(RING - 78, h / 24)
          return (
            <text
              key={h}
              x={x}
              y={y + 30}
              textAnchor="middle"
              className="fill-cream-muted text-6xl font-bold tabular-nums"
            >
              {h}
            </text>
          )
        })}
      </Fade>
    </svg>
  )
}

/** 2.2 你最常對 Agent 生氣的理由: the sentence you keep typing, and when. */
export function AngerReasons({ vm, progress, active }: StoryProps) {
  const a = angerValue(vm)
  const showRing = a?.peak != null
  useTextDim(active, [ZONE_DIM.z1, ZONE_DIM.z2, ZONE_DIM.z3, ZONE_DIM.z4])
  // Second beat: the camera looks down on the planet while the clock ring draws.
  useSceneBeat(
    progress,
    active && showRing,
    T22.ring / ANGER_MS,
    () => angerScene(vm),
    () => angerTopDown(vm),
  )
  const top = a ? topReason(a) : null
  if (!a || !top) return null
  const pctAt = QUOTE_END + 120
  const pct = countUpEnds(top.pct, pctAt)
  const peak = peakText(a)
  const loop = loopText(a)
  const said = saidText(a)
  const warmth = warmthText(a)

  return (
    <StoryStage
      z1={
        <Reveal at={T22.label} className="text-lg font-bold text-cream-muted">
          <h2>{act2Copy.angerLabel.text}</h2>
        </Reveal>
      }
      z2={
        <div className="flex flex-col gap-2 self-stretch" data-hero>
          <Reveal at={T22.quote} variant="hero" className="origin-left">
            <Headline size="text-4xl" className="font-black text-lavender">
              {quoteText(a)}
            </Headline>
          </Reveal>
          {said ? (
            <Reveal at={T22.quote + 900} className="flex flex-col">
              <span className="text-sm text-cream-muted">{act2Copy.angerYouSaid.text}</span>
              <blockquote className="text-base font-bold" data-anger-said>
                {said}
              </blockquote>
            </Reveal>
          ) : null}
          <p className="flex flex-wrap items-baseline justify-end gap-x-1.5 font-black">
            <Reveal inline at={pctAt} variant="hero" className="origin-right text-5xl">
              <CountUp value={top.pct} at={pctAt} />
            </Reveal>
            <Reveal inline at={pct.label} className="text-2xl">
              %
            </Reveal>
            <Reveal inline at={pct.label} className="text-sm font-bold text-cream-muted">
              {act2Copy.pctAngerUnit.text}
            </Reveal>
          </p>
        </div>
      }
      z3={
        showRing && peak ? (
          <div className="flex h-full flex-col items-center gap-1">
            <div className="min-h-0 flex-1">
              <HourRing density={hourDensity(a)} peak={(h) => inPeak(a, h)} />
            </div>
            <Reveal
              at={T22.ring + T22.ringDraw + T22.peakAfterRing}
              className="text-base font-bold"
            >
              <p>{peak}</p>
            </Reveal>
          </div>
        ) : null
      }
      z4={
        loop || warmth ? (
          <div className="flex flex-col gap-0.5 text-sm">
            {loop ? (
              <Reveal at={T22.loop} className="text-cream-muted tabular-nums">
                <p>{loop}</p>
              </Reveal>
            ) : null}
            {warmth ? (
              <Reveal at={T22.loop + 900} className="font-bold">
                <p data-anger-warmth>{warmth}</p>
              </Reveal>
            ) : null}
          </div>
        ) : null
      }
    />
  )
}
