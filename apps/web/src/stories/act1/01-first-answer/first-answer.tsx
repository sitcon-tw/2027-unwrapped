import { act1Copy } from '@unwrapped/content/copy/act1'
import type { LocalMoment, StoryProps } from '@unwrapped/model'
import { useRef } from 'react'

import { CountUp, Reveal } from '@/motion'
import { pad2, StoryStage, useProgressEffect, useTextDim, ZONE_DIM } from '@/stories/common'
import { useStoryUniverse } from '@/stories/universe-context'
import { duration } from '@/styles/motion'

import { datePartOfDateTime, dateOnlyText, firstAnswerLayout } from './model'
import { firstAnswerScene } from './scene'

export const FIRST_ANSWER_MS = 7000
/** Storyboard 1.1 timeline (ms). */
export const T11 = { label1: 120, hero: 360, label2: 3200, date2: 3440 } as const

const kicker = 'text-lg font-bold text-cream-muted'

/** Date on one line, the time below it with its minutes counting up. */
function MomentHero({ moment }: { moment: LocalMoment }) {
  return (
    <Reveal at={T11.hero} variant="hero" className="flex origin-left flex-col">
      <span className="text-3xl font-black">{datePartOfDateTime(moment)}</span>
      <span className="text-7xl font-black text-celestial tabular-nums">
        {pad2(moment.hour)}:
        <CountUp value={moment.minute} at={T11.hero} format={pad2} />
      </span>
    </Reveal>
  )
}

/** 1.1 第一個答案: the first commit of the year, then the first time you asked an agent. */
export function FirstAnswer({ vm, progress, active }: StoryProps) {
  const universe = useStoryUniverse()
  const layout = firstAnswerLayout(vm)
  const orbitShown = useRef(false)
  useTextDim(active, [ZONE_DIM.z1, ZONE_DIM.z2, ZONE_DIM.z3])

  // Second beat: the first faint orbit appears next to the lone particle.
  useProgressEffect(progress, active && layout?.kind === 'both', (p) => {
    const beat = p * FIRST_ANSWER_MS >= T11.label2
    if (beat === orbitShown.current || !universe) return
    orbitShown.current = beat
    universe.setScene(firstAnswerScene(vm, beat), { duration: duration.scene })
  })

  if (!layout) return null
  if (layout.kind === 'agent') {
    return (
      <StoryStage
        z1={
          <Reveal at={T11.label1} className={kicker}>
            <h2>{act1Copy.firstAgentLabel.text}</h2>
          </Reveal>
        }
        z2={
          <Reveal at={T11.hero} variant="hero" className="origin-left">
            <p className="text-5xl font-black text-celestial">{dateOnlyText(layout.agent)}</p>
          </Reveal>
        }
      />
    )
  }
  return (
    <StoryStage
      z1={
        <Reveal at={T11.label1} className={kicker}>
          <h2>{act1Copy.firstCommitLabel.text}</h2>
        </Reveal>
      }
      z2={<MomentHero moment={layout.commit} />}
      z3={
        layout.kind === 'both' ? (
          <div className="flex flex-col gap-1">
            <Reveal at={T11.label2} className={kicker}>
              <h3>{act1Copy.firstAgentLabel.text}</h3>
            </Reveal>
            <Reveal at={T11.date2}>
              <p className="text-3xl font-black">{dateOnlyText(layout.agent)}</p>
            </Reveal>
          </div>
        ) : null
      }
    />
  )
}
