import type { StoryProps } from '@unwrapped/model'
import { m, useTransform } from 'motion/react'
import { type ReactNode, useState } from 'react'

import { GuessThenReveal, Reveal, useLocalProgress, useStoryTimeline } from '@/motion'
import { StoryStage, useProgressEffect, useTextDim, ZONE_DIM } from '@/stories/common'
import { progressWindow } from '@/stories/engine/timeline'
import { duration } from '@/styles/motion'
import { cn } from '@/ui'

import {
  answerText,
  guessValue,
  monthText,
  peakText,
  questionText,
  T12G,
  T12G_TIMING,
} from './model'

const SPEC = { kind: 'interactive', ...T12G_TIMING } as const
const REVEAL_AT = progressWindow(SPEC, T12G.answer, 0, 'reveal')[0]

/** The quiz leaves after the hold. */
function QuizLayer({ children }: { children: ReactNode }) {
  const { reducedMotion } = useStoryTimeline()
  const t = useLocalProgress(
    T12G.quizExit,
    reducedMotion ? duration.crossfade : duration.exit,
    'reveal',
  )
  const opacity = useTransform(t, (v) => 1 - v)
  return (
    <m.div className="col-start-1 row-start-1" style={{ opacity }}>
      {children}
    </m.div>
  )
}

/** 1.2 猜猜哪個月: pick the month you wrote the most; the answer and its number follow. */
export function MonthGuess(props: StoryProps) {
  const { vm, progress, active } = props
  const g = guessValue(vm)
  useTextDim(active, [ZONE_DIM.z1, ZONE_DIM.z2, ZONE_DIM.z3])
  const [revealed, setRevealed] = useState(false)
  useProgressEffect(progress, active && g !== null, (v) => setRevealed(v >= REVEAL_AT))

  if (!g) return null
  const question = questionText(g)
  return (
    <StoryStage
      z1={
        <QuizLayer>
          <Reveal at={T12G.question} className="text-2xl font-black">
            <h2>{question}</h2>
          </Reveal>
        </QuizLayer>
      }
      z2={
        // Both layers centre in the shared cell: the answer (laid out while still hidden) is
        // taller than the options, and a top-aligned option grid sat above Z2, over the question.
        <div className="grid items-center">
          <QuizLayer>
            <GuessThenReveal
              label={question}
              options={g.options.map((month) => ({ id: String(month), label: monthText(month) }))}
              answerId={String(g.peak)}
              at={T12G.options}
              onDone={() => props.onInteractiveDone()}
              className="*:grid *:grid-cols-2"
            />
          </QuizLayer>
          <div
            className={cn(
              'col-start-1 row-start-1 flex flex-col justify-center gap-3',
              // Shares the grid cell with the options and paints over them:
              // let taps through until the answer is shown.
              !revealed && 'pointer-events-none',
            )}
            aria-hidden={!revealed}
          >
            <Reveal at={T12G.answer} phase="reveal" variant="hero" className="origin-left">
              <p className="text-7xl font-black text-celestial" data-month-answer>
                {answerText(g)}
              </p>
            </Reveal>
            <Reveal at={T12G.detail} phase="reveal">
              <p className="text-2xl font-bold">{peakText(g)}</p>
            </Reveal>
          </div>
        </div>
      }
    >
      <div aria-live="polite" className="sr-only">
        {active && revealed ? `${answerText(g)}. ${peakText(g)}` : ''}
      </div>
    </StoryStage>
  )
}
