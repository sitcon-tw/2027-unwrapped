import { act2Copy } from '@unwrapped/content/copy/act2'
import type { AxisVM, PersonaCode, StoryProps } from '@unwrapped/model'
import { cubicBezier, m, useTransform } from 'motion/react'
import { Fragment } from 'react'

import { personaLine, personaName } from '@/cards/templates/labels'
import { Reveal, useLocalProgress, useStoryTimeline } from '@/motion'
import { StoryStage, useProgressEffect, useTextDim } from '@/stories/common'
import { useStoryUniverse } from '@/stories/universe-context'
import { duration, ease, stagger } from '@/styles/motion'

import {
  AXIS_ENDS,
  AXIS_ORDER,
  axisFraction,
  codeTimes,
  compareLine,
  evidenceText,
  isHigh,
  mbtiText,
  PERSONA_MS,
  personaValue,
  T25,
} from './model'

import { ACT2_DIM } from '../common'

const easeEnter = cubicBezier(...ease.enter)

/** Particles at rest, and the flash when the type lands (storyboard: all orbits light up at once). */
const LIT_REST = 0.6
const FLASH_MS = 600

/** Lit ratio at `ms`: a short flash right after the code settles. */
export function personaLit(ms: number, reduced: boolean): number {
  if (reduced) return 1
  const { settled } = codeTimes()
  return ms >= settled && ms < settled + FLASH_MS ? 1 : LIT_REST
}

/** An end label with its first letter (the code letter) in Lavender. */
function End({ text, chosen }: { text: string; chosen: boolean }) {
  return (
    <span className={chosen ? 'font-black text-cream' : 'text-cream-muted'}>
      <span className="text-lavender">{text.slice(0, 1)}</span>
      {text.slice(1)}
    </span>
  )
}

const TRACK = 1000

/** One axis: both ends, and a dot sliding from the middle to where you sit. */
function Axis({ axis, at, evidence }: { axis: AxisVM; at: number; evidence: string | null }) {
  const { reducedMotion } = useStoryTimeline()
  const t = useLocalProgress(at, reducedMotion ? duration.crossfade : duration.enterHero)
  const target = axisFraction(axis) * TRACK
  const x = useTransform(t, (v) =>
    reducedMotion ? target : TRACK / 2 + (target - TRACK / 2) * easeEnter(v),
  )
  const opacity = useTransform(t, (v) => (v > 0 ? 1 : 0))
  const ends = AXIS_ENDS[axis.axis]
  const high = isHigh(axis)
  return (
    <div className="flex flex-col" data-axis={axis.axis}>
      <Reveal at={at} className="flex justify-between text-sm">
        <End text={ends.low} chosen={!high} />
        <End text={ends.high} chosen={high} />
      </Reveal>
      <svg viewBox={`-20 -14 ${TRACK + 40} 28`} className="w-full" aria-hidden="true">
        <m.line
          x1={0}
          x2={TRACK}
          y1={0}
          y2={0}
          className="stroke-cream-line"
          strokeWidth={4}
          style={{ opacity }}
        />
        <m.circle cx={0} cy={0} r={12} className="fill-lavender" style={{ x, opacity }} />
      </svg>
      {evidence ? (
        <Reveal at={at + 300} className="text-xs text-cream-muted tabular-nums">
          <p data-axis-evidence>{evidence}</p>
        </Reveal>
      ) : null}
    </div>
  )
}

/** A code with the letters that differ from the other code underlined in Signal Pink. */
function MarkedCode({ code, differing }: { code: PersonaCode; differing: boolean[] }) {
  return (
    <span className="font-black tabular-nums">
      {[...code].map((letter, i) => (
        <span
          key={i}
          className={
            differing[i] ? 'underline decoration-signal decoration-2 underline-offset-4' : undefined
          }
        >
          {letter}
        </span>
      ))}
    </span>
  )
}

/** 2.5 你的 Agent 人格: the four-letter type, celebrated, with the four axes behind it. */
export function AgentPersona({ vm, progress, active, reducedMotion }: StoryProps) {
  const universe = useStoryUniverse()
  const p = personaValue(vm)
  useTextDim(active, [ACT2_DIM.z1, ACT2_DIM.z2, ACT2_DIM.z3, ACT2_DIM.z4])
  useProgressEffect(progress, active && p !== null, (v) => {
    universe?.setLitRatio(personaLit(v * PERSONA_MS, reducedMotion))
  })
  if (!p) return null
  const times = codeTimes()
  const compare = compareLine(p)
  const mbti = mbtiText(p)
  const axes = AXIS_ORDER.map((k) => p.axes.find((a) => a.axis === k)!)

  return (
    <StoryStage
      z1={
        <Reveal at={T25.label} className="text-lg font-bold text-cream-muted">
          <h2>{act2Copy.personaLabel.text}</h2>
        </Reveal>
      }
      z2={
        <div className="flex flex-col" data-hero>
          <p className="flex text-6xl font-black text-lavender" aria-label={p.code}>
            {[...p.code].map((letter, i) => (
              <Reveal
                key={i}
                inline
                at={times.letter(i)}
                variant="celebrate"
                className="inline-block origin-bottom"
              >
                <span aria-hidden="true">{letter}</span>
              </Reveal>
            ))}
          </p>
          <Reveal at={times.name} className="text-4xl font-black">
            <p>{personaName(p.code)}</p>
          </Reveal>
          <Reveal at={times.line} className="text-lg font-bold text-cream-muted">
            <p>{personaLine(p.code)}</p>
          </Reveal>
        </div>
      }
      z3={
        <div className="flex flex-col gap-1">
          {axes.map((a, i) => (
            <Axis
              key={a.axis}
              axis={a}
              at={T25.axes + i * stagger.item}
              evidence={evidenceText(p, a.axis)}
            />
          ))}
        </div>
      }
      z4={
        compare || mbti ? (
          <Reveal at={T25.compare} className="flex items-baseline justify-between gap-3">
            {compare ? (
              <p className="text-base font-bold" data-compare={compare.kind}>
                {compare.kind === 'same'
                  ? compare.text
                  : compare.parts.map((part, i) => (
                      <Fragment key={i}>
                        {'text' in part ? part.text : <MarkedCode {...part} />}
                      </Fragment>
                    ))}
              </p>
            ) : (
              <span />
            )}
            {mbti ? (
              <p className="text-sm whitespace-nowrap text-cream-muted" data-mbti>
                {mbti}
              </p>
            ) : null}
          </Reveal>
        ) : null
      }
    />
  )
}
