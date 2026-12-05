import { flowCopy } from '@unwrapped/content/copy/flow'
import { quizCopy } from '@unwrapped/content/copy/quiz'
import type { OptionLetter } from '@unwrapped/model'
import { AnimatePresence, m } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { Headline } from '@/stories/common/headline'
import { duration, stagger, transition } from '@/styles/motion'
import { Button, ChevronIcon, Progress, RadioCard, RadioGroup } from '@/ui'

import { phraseBreaks, progressLabel, progressOf, questionCopy, shuffledOptions, T } from './model'
import { type Direction, In, QuizPage, TITLE, TITLE_BOX } from './page'

export interface QuestionStepProps {
  n: number
  seed: number
  dir: Direction
  /** The user has moved past question 1, so the bar no longer claims 42. */
  revealed: boolean
  answer: OptionLetter | undefined
  /** Record an answer (arrow keys change it without leaving the page). */
  onAnswer: (n: number, letter: OptionLetter) => void
  /** Leave for the next page. */
  onNext: (n: number) => void
  onBack: (n: number) => void
}

/**
 * Q1–Q12 (storyboard §Q): progress (the "42" joke on 1, revealed on 2), the situation, four
 * options as large radio cards in this quiz's seeded order. A click or Space picks, holds
 * `duration.holdBeforeAdvance`, then moves on; the back button allows changing an answer.
 */
export function QuestionStep({
  n,
  seed,
  dir,
  revealed,
  answer,
  onAnswer,
  onNext,
  onBack,
}: QuestionStepProps) {
  const q = useMemo(() => questionCopy(n), [n])
  const options = useMemo(() => shuffledOptions(seed, n), [seed, n])
  const progress = progressOf(n, revealed)
  const label = progressLabel(progress.index, progress.total)
  const [leaving, setLeaving] = useState(false)
  const timer = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current)
    },
    [],
  )

  const pick = (letter: OptionLetter) => {
    if (leaving) return
    onAnswer(n, letter)
    setLeaving(true)
    timer.current = window.setTimeout(() => onNext(n), duration.holdBeforeAdvance)
  }

  return (
    <QuizPage dir={dir} label={`q${n}`}>
      {/* Z1 top edge: progress and, on question 2 only, the joke note. */}
      <Progress
        value={(progress.index / progress.total) * 100}
        tone="lavender"
        aria-label={label}
        aria-valuetext={label}
      >
        <div className="flex items-baseline gap-3">
          <span className="text-sm font-bold text-cream tabular-nums" data-progress>
            {label}
          </span>
          <AnimatePresence initial>
            {progress.joke ? (
              <m.span
                key="joke"
                className="text-xs text-cream-muted"
                data-joke
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, transition: transition.ui }}
                exit={{ opacity: 0, transition: transition.exitFast }}
              >
                {quizCopy.jokeNote.text}
              </m.span>
            ) : null}
          </AnimatePresence>
        </div>
      </Progress>

      <In at={T.prompt} dir={dir} className="mt-10">
        <div id={`quiz-q${n}`} className={TITLE_BOX}>
          <Headline as="h2" size="text-2xl" className={TITLE}>
            {phraseBreaks(q.prompt)}
          </Headline>
        </div>
      </In>

      <div className="mt-8">
        <RadioGroup
          aria-labelledby={`quiz-q${n}`}
          value={answer ?? null}
          onValueChange={(v) => {
            if (!leaving) onAnswer(n, v as OptionLetter)
          }}
        >
          {options.map((o, i) => (
            <In
              key={o.letter}
              at={T.options + i * stagger.item}
              dir={dir}
              className="rounded-lg bg-navy"
            >
              <RadioCard
                value={o.letter}
                label={o.text}
                data-option={o.letter}
                onClick={() => pick(o.letter)}
              />
            </In>
          ))}
        </RadioGroup>
      </div>

      <div className="flex-1" />

      {/* Z4 left: back. */}
      <In at={T.back} dir={dir} className="mt-6 flex">
        <Button
          variant="ghost"
          size="icon"
          aria-label={flowCopy.back.text}
          disabled={leaving}
          onClick={() => onBack(n)}
        >
          <span className="flex rotate-90">
            <ChevronIcon />
          </span>
        </Button>
      </In>
    </QuizPage>
  )
}
