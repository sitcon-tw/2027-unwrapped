import { act2Copy } from '@unwrapped/content/copy/act2'
import type { StoryProps } from '@unwrapped/model'
import { useRef } from 'react'

import { CountUp, countUpEnds, Reveal } from '@/motion'
import { percent, StoryStage, useTextDim, ZONE_DIM } from '@/stories/common'
import { stagger } from '@/styles/motion'

import { collabText } from '@/cards/templates/labels'

import { arcPath, DrawnPath, Fade, PlanetOverlay, polar, usePlanetRect } from '../common'
import {
  collabArcs,
  collabValue,
  exampleLines,
  legendTurns,
  T23,
  typeLine,
  typeName,
} from './model'

const R = 220
const LABEL_R = 290

/** 2.3 你和 Agent 們怎麼合作: the orbit split into one arc per style, arc length = share. */
export function CollabStyles({ vm, active }: StoryProps) {
  const stage = useRef<HTMLDivElement>(null)
  const rect = usePlanetRect(stage, active)
  useTextDim(active, [ZONE_DIM.z1, ZONE_DIM.z2, ZONE_DIM.z4])
  const c = collabValue(vm)
  if (!c) return null
  const pct = percent(c.top.share)
  const count = countUpEnds(pct, T23.pct)
  const nameAt = count.label
  const lineAt = nameAt + 200
  const arcs = collabArcs(c)
  const others = arcs.filter((a) => !a.top)
  const turns = legendTurns(others)
  const example = exampleLines(c)

  return (
    <StoryStage
      stageRef={stage}
      z1={
        <Reveal at={T23.label} className="text-lg font-bold text-cream-muted">
          <h2>{act2Copy.collabLabel.text}</h2>
        </Reveal>
      }
      z2={
        // Top-aligned: the arcs own Z3 around your planet.
        <div className="flex h-full flex-col items-start justify-start" data-hero>
          <p className="flex flex-col">
            <span className="flex items-baseline font-black text-lavender">
              <Reveal inline at={T23.pct} variant="hero" className="origin-left text-6xl">
                <CountUp value={pct} at={T23.pct} />
              </Reveal>
              <Reveal inline at={count.label} className="text-3xl">
                %
              </Reveal>
            </span>
            <Reveal inline at={nameAt} className="text-4xl font-black">
              {typeName(c.top.code)}
            </Reveal>
          </p>
          <Reveal at={lineAt} className="text-lg font-bold text-cream-muted">
            <p>{typeLine(c.top.code)}</p>
          </Reveal>
        </div>
      }
      z4={
        // Below the arcs: under the type line, the example ran into the legend labels that sit
        // above the planet (12 o'clock), even on the 390 × 844 frame.
        example ? (
          <Reveal at={lineAt + 1200} className="flex flex-col text-sm" data-collab-example>
            <span className="font-bold">{example[0]}</span>
            <span className="text-cream-muted tabular-nums">{example[1]}</span>
          </Reveal>
        ) : null
      }
    >
      <PlanetOverlay rect={rect}>
        {arcs.map((a, i) => (
          <DrawnPath
            key={a.code}
            d={arcPath(R, a.from, a.to)}
            at={T23.arcs + i * stagger.item}
            length={T23.arcDraw}
            className={a.top ? 'stroke-lavender' : 'stroke-cream-faint'}
            strokeWidth={a.top ? 30 : 16}
          />
        ))}
        {others.map((a, i) => {
          const [x, y] = polar(LABEL_R, turns[i]!)
          return (
            <Fade key={a.code} at={T23.legend + i * stagger.item}>
              <text
                x={x}
                y={y + 14}
                textAnchor={x > 20 ? 'start' : x < -20 ? 'end' : 'middle'}
                className="fill-cream-muted text-4xl font-bold"
              >
                {`${collabText(a.code)} ${percent(a.share)}%`}
              </text>
            </Fade>
          )
        })}
      </PlanetOverlay>
    </StoryStage>
  )
}
