import { act2Copy } from '@unwrapped/content/copy/act2'
import type { StoryProps } from '@unwrapped/model'
import { useRef } from 'react'

import { CountUp, Reveal, Stagger } from '@/motion'
import { StoryStage, useTextDim } from '@/stories/common'
import { stagger } from '@/styles/motion'

import { ACT2_DIM, DrawnPath, Fade, PlanetOverlay, polar, usePlanetRect } from '../common'
import {
  didText,
  isSolo,
  lineup42Text,
  lineupRangeText,
  lineupTimes,
  lineupValue,
  MAX_DOTS,
  orbitAgents,
  pagesText,
  T21,
  topModels,
} from './model'
import { Solo } from './solo'

/** Orbit radii in the overlay's 1000-unit space; the planet sits inside the first. */
const RADII = [200, 260, 320, 380] as const
/** Where each orbit's name sits (turns from 12 o'clock), spread so they never stack. */
const LABEL_TURN = [0.12, 0.37, 0.62, 0.87] as const
/** Orbits are flattened like the universe's tilted plane. */
const FLATTEN = 0.42

function ellipse(r: number): string {
  const ry = r * FLATTEN
  return `M${-r} 0A${r} ${ry} 0 1 1 ${r} 0A${r} ${ry} 0 1 1 ${-r} 0`
}

/** Session dots spread along the orbit (density once there are more than MAX_DOTS). */
function dots(r: number, sessions: number, seed: number): [number, number][] {
  const n = Math.min(sessions, MAX_DOTS)
  return Array.from({ length: n }, (_, i) => {
    const [x, y] = polar(r, (i + 0.5 + (seed % 7) / 7) / n)
    return [x, y * FLATTEN]
  })
}

/** An agent's name pinned just outside its orbit, anchored away from the planet. */
function OrbitLabel({
  r,
  turn,
  at,
  children,
}: {
  r: number
  turn: number
  at: number
  children: string
}) {
  const [x, y] = polar(r, turn)
  const right = x >= 0
  return (
    <Fade at={at}>
      <text
        x={x + (right ? 14 : -14)}
        y={y * FLATTEN + (y < 0 ? -10 : 40)}
        textAnchor={right ? 'start' : 'end'}
        // The names sit on the lit planet, which 2.1 keeps bright: a navy halo behind the
        // glyphs (stroke painted first) keeps them >= 4.5:1 without dimming the planet (V1-9).
        className="fill-cream stroke-navy text-4xl font-bold"
        strokeWidth={14}
        strokeLinejoin="round"
        paintOrder="stroke"
      >
        {children}
      </text>
    </Fade>
  )
}

/** 2.1 你的 Agent 陣容 (or 2.0 when there is no agent: same slot). */
export function AgentLineup(props: StoryProps) {
  if (isSolo(props.vm)) return <Solo {...props} />
  return <Lineup {...props} />
}

function Lineup({ vm, active }: StoryProps) {
  const stage = useRef<HTMLDivElement>(null)
  const rect = usePlanetRect(stage, active)
  useTextDim(active, [ACT2_DIM.z1, ACT2_DIM.z2, ACT2_DIM.z4])
  const l = lineupValue(vm)
  if (!l) return null
  const agents = orbitAgents(l)
  const times = lineupTimes(l)
  const models = topModels(l)
  const range = lineupRangeText(l)
  const clue = lineup42Text(vm)
  const pages = pagesText(l)
  const did = didText(l)
  const orbitAt = (i: number) => T21.orbits + i * stagger.item * 4

  return (
    <StoryStage
      stageRef={stage}
      z1={
        <Reveal at={T21.label} className="text-lg font-bold text-cream-muted">
          <h2>{act2Copy.lineupLabel.text}</h2>
        </Reveal>
      }
      z2={
        // Top-aligned: the orbits own the space below (around your planet in Z3).
        <div className="flex h-full flex-col items-start justify-start gap-2" data-hero>
          <p className="flex flex-col">
            <Reveal
              inline
              at={T21.sessions}
              variant="hero"
              className="origin-left text-6xl font-black text-lavender"
            >
              <CountUp value={l.sessions} at={T21.sessions} />
            </Reveal>
            <Reveal inline at={times.count.label} className="text-xl font-bold">
              {act2Copy.lineupSessionsUnit.text}
            </Reveal>
          </p>
          <Stagger at={times.models} className="flex flex-wrap gap-1.5" inline>
            {models.map((name) => (
              <span
                key={name}
                className="inline-block rounded-full border border-lavender px-2 py-0.5 text-xs font-bold whitespace-nowrap"
              >
                {name}
              </span>
            ))}
          </Stagger>
          <Reveal at={times.words} className="flex flex-wrap items-baseline gap-x-2">
            <CountUp value={l.charsTyped} at={times.words} className="text-2xl font-black" />
            <span className="text-sm font-bold text-cream-muted">
              {act2Copy.lineupWordsUnit.text}
            </span>
            {pages ? <span className="text-sm font-bold text-lavender">{pages}</span> : null}
          </Reveal>
          {did ? (
            <Reveal at={times.words + stagger.item * 3} className="text-sm font-bold">
              <p data-lineup-did>{did}</p>
            </Reveal>
          ) : null}
        </div>
      }
      z4={
        range || clue ? (
          <div className="flex flex-col gap-0.5 text-sm">
            {range ? (
              <Reveal at={T21.range} className="text-cream-muted tabular-nums">
                <p>{range}</p>
              </Reveal>
            ) : null}
            {clue ? (
              <span className="opacity-40">
                <Reveal at={T21.clue} className="tabular-nums">
                  <p>{clue}</p>
                </Reveal>
              </span>
            ) : null}
          </div>
        ) : null
      }
    >
      <PlanetOverlay rect={rect}>
        {agents.map((a, i) => {
          const r = RADII[i]!
          const at = orbitAt(i)
          return (
            <g key={a.id} data-orbit={a.name}>
              <DrawnPath
                d={ellipse(r)}
                at={at}
                length={T21.orbitDraw}
                className="stroke-lavender opacity-60"
                strokeWidth={3}
              />
              <Fade at={at + T21.orbitDraw / 2}>
                {dots(r, a.sessions, a.id).map(([x, y], k) => (
                  <circle key={k} cx={x} cy={y} r={7} className="fill-cream" />
                ))}
              </Fade>
            </g>
          )
        })}
        {/* Names after every orbit, so no later orbit's dots are drawn over a name. */}
        {agents.map((a, i) => (
          <OrbitLabel
            key={a.id}
            r={RADII[i]!}
            turn={LABEL_TURN[i]!}
            at={orbitAt(i) + T21.orbitDraw / 2}
          >
            {a.name}
          </OrbitLabel>
        ))}
      </PlanetOverlay>
    </StoryStage>
  )
}
