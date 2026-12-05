import { act3Copy } from '@unwrapped/content/copy/act3'
import type { StoryProps } from '@unwrapped/model'

import { CountUp, Reveal } from '@/motion'
import { formatNumber, StoryStage, useTextDim, ZONE_DIM } from '@/stories/common'

import { Cheese } from './cheese'
import { beatNumber, beats, holeCount, T31, whysValue } from './model'

const BEAT_AT = [T31.beat1, T31.beat2, T31.beat3] as const
const BEAT_EXIT = [T31.beat2, T31.beat3, undefined] as const

/** 3.1 三個為什麼: the cheese gets a hole per "why"; three theme questions, three numbers. */
export function ThreeWhys({ vm, active }: StoryProps) {
  const w = whysValue(vm)
  useTextDim(active, [ZONE_DIM.z1, ZONE_DIM.z3, ZONE_DIM.z4])
  if (!w) return null
  const list = beats(w)
  return (
    <StoryStage
      centerHero
      z1={
        <Reveal at={T31.questions} className="flex items-baseline gap-2 font-black">
          <CountUp value={w.questions} at={T31.questions} className="text-4xl" />
          <span className="text-xl">{act3Copy.whyQuestionsUnit.text}</span>
        </Reveal>
      }
      z2={<Cheese holes={holeCount(w)} />}
      z3={
        <div className="grid">
          {list.map((b, i) => (
            <Reveal
              key={b.key}
              at={BEAT_AT[i]}
              exitAt={BEAT_EXIT[i]}
              className="col-start-1 row-start-1 flex flex-col gap-1"
            >
              <p className="text-lg font-bold text-cream-muted">{b.question}</p>
              <p className="flex flex-wrap items-baseline gap-x-3">
                <CountUp
                  value={b.value}
                  at={BEAT_AT[i]}
                  className={i === 0 ? 'text-5xl font-black text-signal' : 'text-5xl font-black'}
                  format={b.percent ? (n) => `${n}%` : formatNumber}
                />
                {b.unit ? <span className="text-xl font-black">{b.unit}</span> : null}
                <span className="text-lg font-bold">{b.label}</span>
              </p>
            </Reveal>
          ))}
        </div>
      }
      z4={
        <Reveal at={T31.row} className="grid grid-cols-3 gap-2">
          {list.map((b, i) => (
            <p key={b.key} className="flex flex-col">
              <span
                className={
                  i === 0
                    ? 'text-lg font-black text-signal tabular-nums'
                    : 'text-lg font-black tabular-nums'
                }
              >
                {beatNumber(b)}
              </span>
              <span className="text-xs font-bold text-cream-muted">{b.label}</span>
            </p>
          ))}
        </Reveal>
      }
    />
  )
}
