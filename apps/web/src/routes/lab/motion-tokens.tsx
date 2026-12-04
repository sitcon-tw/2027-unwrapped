import type { CSSProperties } from 'react'

import {
  actCardTimeline,
  type Bezier,
  countUpDuration,
  cssBezier,
  dampingRatio,
  duration,
  ease,
  offset,
  scale,
  spring,
  springSamples,
  springSettleMs,
  stagger,
  timing,
  universe,
} from '@/styles/motion'

import { LabCaption, LabSection } from './section'

const PLOT = 100

/** y in a 100×100 plot, leaving 10% headroom top and bottom for overshoot. */
function plotY(value: number): string {
  return (PLOT - value * PLOT * 0.8 - PLOT * 0.1).toFixed(2)
}

/** Samples a cubic-bezier easing as an SVG path. */
function bezierPath([x1, y1, x2, y2]: Bezier): string {
  const points: string[] = []
  for (let i = 0; i <= 40; i++) {
    const t = i / 40
    const mt = 1 - t
    const x = 3 * mt * mt * t * x1 + 3 * mt * t * t * x2 + t * t * t
    const y = 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t * t * t
    points.push(`${(x * PLOT).toFixed(2)},${plotY(y)}`)
  }
  return `M${points.join(' L')}`
}

/** Plots the same 60 samples that springEase() and the CSS linear() use. */
function springPath(samples: number[]): string {
  const last = samples.length - 1
  return `M${samples.map((v, i) => `${((i / last) * PLOT).toFixed(2)},${plotY(v)}`).join(' L')}`
}

function Curve({ label, detail, d }: { label: string; detail: string; d: string }) {
  return (
    <figure className="flex flex-col gap-2">
      <svg
        viewBox="0 0 100 100"
        className="aspect-square w-full rounded-md border border-cream-line bg-cream-wash"
        aria-hidden="true"
      >
        <path
          d="M0 90 H100 M0 10 H100"
          className="stroke-cream-line"
          strokeDasharray="2 3"
          fill="none"
        />
        <path
          d={d}
          className="stroke-celestial"
          strokeWidth={2}
          fill="none"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <figcaption className="flex flex-col">
        <span className="text-sm font-bold">{label}</span>
        <span className="text-xs text-cream-muted">{detail}</span>
      </figcaption>
    </figure>
  )
}

function Bar({
  name,
  value,
  max,
  unit = 'ms',
}: {
  name: string
  value: number
  max: number
  unit?: string
}) {
  return (
    <li className="grid grid-cols-5 items-center gap-3">
      <span className="col-span-2 text-sm font-bold">{name}</span>
      <span className="relative col-span-2 h-2 overflow-hidden rounded-full bg-cream-line">
        <span
          className="absolute inset-0 progress-fill rounded-full bg-orbit"
          style={{ '--progress': value / max } as CSSProperties}
        />
      </span>
      <span className="text-right text-sm text-cream-muted tabular-nums">
        {Math.round(value)}
        {unit}
      </span>
    </li>
  )
}

function ValueList({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
      {rows.map(([name, value]) => (
        <div key={name} className="contents">
          <dt className="text-sm font-bold">{name}</dt>
          <dd className="text-right text-sm text-cream-muted tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

type Lane = {
  label: string
  span: readonly [number, number]
  tone: 'orbit' | 'lavender' | 'signal' | 'cream'
}

const LANE_H = 14
const LANE_GAP = 8

/** Gantt-style timeline drawn in SVG (positions are attributes, not styles). */
function Timeline({ title, total, lanes }: { title: string; total: number; lanes: Lane[] }) {
  const height = lanes.length * (LANE_H + LANE_GAP)
  return (
    <figure className="flex flex-col gap-2">
      <svg
        viewBox={`0 0 ${total} ${height}`}
        preserveAspectRatio="none"
        className="h-24 w-full"
        role="img"
        aria-label={title}
      >
        {lanes.map((lane, i) => (
          <rect
            key={lane.label}
            x={lane.span[0]}
            y={i * (LANE_H + LANE_GAP)}
            width={lane.span[1] - lane.span[0]}
            height={LANE_H}
            className={
              lane.tone === 'orbit'
                ? 'fill-orbit'
                : lane.tone === 'lavender'
                  ? 'fill-lavender'
                  : lane.tone === 'signal'
                    ? 'fill-signal'
                    : 'fill-cream-faint'
            }
          />
        ))}
      </svg>
      <figcaption className="flex flex-col gap-1">
        <span className="text-sm font-bold">{title}</span>
        <ul className="flex flex-col gap-0.5">
          {lanes.map((lane) => (
            <li
              key={lane.label}
              className="flex justify-between text-xs text-cream-muted tabular-nums"
            >
              <span>{lane.label}</span>
              <span>
                {lane.span[0]}–{lane.span[1]}ms
              </span>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  )
}

function actLanes(card: (typeof actCardTimeline)[keyof typeof actCardTimeline]): Lane[] {
  return [
    { label: 'universe palette (actScene)', span: [0, duration.actScene], tone: 'cream' },
    { label: 'keyword in (heroFrom)', span: card.keyword, tone: 'orbit' },
    { label: 'act title in (enterY)', span: card.title, tone: 'lavender' },
    { label: 'hold', span: card.hold, tone: 'cream' },
    { label: 'exit', span: card.exit, tone: 'signal' },
  ]
}

export function MotionTokens() {
  const turnTotal = timing.firstEnter + duration.enter
  return (
    <LabSection id="lab-motion" title="Motion">
      <p className="text-sm text-cream-muted">Source: docs/design/motion-grammar.md</p>

      <LabCaption>Duration (--duration-*)</LabCaption>
      <ul className="flex flex-col gap-3" data-testid="motion-durations">
        {Object.entries(duration).map(([name, ms]) => (
          <Bar key={name} name={name} value={ms} max={duration.actCardLong} />
        ))}
      </ul>

      <LabCaption>Easing (--ease-*)</LabCaption>
      <div className="grid grid-cols-2 gap-4">
        {Object.entries(ease).map(([name, curve]) => (
          <Curve key={name} label={name} detail={cssBezier(curve)} d={bezierPath(curve)} />
        ))}
      </div>

      <LabCaption>Spring (springEase · --ease-spring-*)</LabCaption>
      <div className="grid grid-cols-2 gap-4">
        {Object.entries(spring).map(([name, token]) => (
          <Curve
            key={name}
            label={name}
            detail={`${token.stiffness}/${token.damping}/${token.mass} · ζ ${dampingRatio(token).toFixed(2)} · ${springSettleMs(token)}ms`}
            d={springPath(springSamples(token))}
          />
        ))}
      </div>

      <LabCaption>Count-up by digits (ease.count)</LabCaption>
      <ul className="flex flex-col gap-3">
        {[1, 10, 100, 1000, 10000, 100000].map((n) => (
          <Bar
            key={n}
            name={n.toLocaleString('en-US')}
            value={countUpDuration(n)}
            max={duration.countUpMax}
          />
        ))}
      </ul>

      <LabCaption>Page turn · {timing.overlap}ms overlap</LabCaption>
      <Timeline
        title="Old page exits while the new one enters"
        total={turnTotal}
        lanes={[
          { label: 'old page exit (exit, ease.exit)', span: [0, duration.exit], tone: 'signal' },
          {
            label: 'new first element (enter, ease.enter)',
            span: [timing.firstEnter, timing.firstEnter + duration.enter],
            tone: 'orbit',
          },
          { label: 'overlap', span: [timing.firstEnter, duration.exit], tone: 'lavender' },
          {
            label: 'universe (scene, ease.move)',
            span: [0, Math.min(duration.scene, turnTotal)],
            tone: 'cream',
          },
        ]}
      />

      <LabCaption>Act card</LabCaption>
      <Timeline
        title={`Acts 1–2 · ${duration.actCard}ms`}
        total={duration.actCardLong}
        lanes={actLanes(actCardTimeline.standard)}
      />
      <Timeline
        title={`Act 3 · ${duration.actCardLong}ms`}
        total={duration.actCardLong}
        lanes={actLanes(actCardTimeline.long)}
      />

      <LabCaption>Universe tween</LabCaption>
      <ValueList
        rows={[
          ['story → story', `${universe.story.duration}ms · move`],
          ['act change', `${universe.act.duration}ms · move`],
          ['flow page', `${universe.flowPage.duration}ms · move`],
          ['morph', `${universe.morph.duration}ms · move`],
          ['reduced motion', `${universe.reduced.duration}ms crossfade`],
        ]}
      />

      <LabCaption>Stagger · offset · scale · timing</LabCaption>
      <ValueList
        rows={[
          ['stagger.line', `${stagger.line}ms`],
          ['stagger.grapheme', `${stagger.grapheme}ms (≤ ${stagger.graphemeLineMax}ms)`],
          ['stagger.item', `${stagger.item}ms`],
          ['stagger.card', `${stagger.card}ms`],
          ['stagger.beat', `${stagger.beatMin}–${stagger.beatMax}ms`],
          ['offset.enterY', `${offset.enterY}px → 0`],
          ['offset.exitY', `0 → ∓${offset.exitY}px`],
          ['scale.heroFrom', `${scale.heroFrom} → 1`],
          ['scale.press', `1 → ${scale.press}`],
          ['scale.celebrateFrom', `${scale.celebrateFrom} → 1`],
          ['timing.labelAfterSettle', `+${timing.labelAfterSettle}ms`],
          ['timing.toast', `${timing.toast}ms`],
        ]}
      />
    </LabSection>
  )
}
