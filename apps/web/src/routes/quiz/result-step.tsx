import { act2Copy } from '@unwrapped/content/copy/act2'
import { cardsCopy } from '@unwrapped/content/copy/cards'
import { quizCopy } from '@unwrapped/content/copy/quiz'
import type { QuizResult } from '@unwrapped/model'
import { m } from 'motion/react'
import { useMemo } from 'react'

import { scale, seconds, spring, stagger } from '@/styles/motion'
import { Button, cn } from '@/ui'

import { axisRow, personaView, T } from './model'
import { type Direction, In, QuizPage } from './page'

/** Dot position for 0..3 high votes: 125/375/625/875‰ of the track (types.ts AxisPosition). */
const DOT = ['left-1/8', 'left-3/8', 'left-5/8', 'left-7/8'] as const

export interface ResultStepProps {
  result: QuizResult
  dir: Direction
  onCards: () => void
  onHasData: () => void
  onRetake: () => void
}

/**
 * Q14 (storyboard §Q14): the quiz edition Agent persona. The type code is the celebration (each
 * letter `scale.celebrateFrom` with `spring.celebrate`), then name and line, the four axes (four
 * steps each), and the way to the B and C cards.
 */
export function ResultStep({ result, dir, onCards, onHasData, onRetake }: ResultStepProps) {
  const view = useMemo(() => personaView(result), [result])
  if (!view) return null
  const announce = [view.code, view.name, view.line].join(', ')

  return (
    <QuizPage dir={dir} label="result">
      <p role="status" className="sr-only">
        {announce}
      </p>

      <In at={T.label} dir={dir} className="mt-4">
        <p className="text-sm font-bold tracking-wide text-cream-muted">
          {act2Copy.personaLabel.text}
          {' · '}
          <span className="text-lavender">{cardsCopy.quizEdition.text}</span>
        </p>
      </In>

      <div aria-hidden="true" className="mt-6 flex gap-1" data-code={view.code}>
        {[...view.code].map((letter, i) => (
          <m.span
            key={i}
            className="text-7xl font-black tracking-tight text-lavender"
            initial={{ opacity: 0, scale: scale.celebrateFrom }}
            animate={{
              opacity: 1,
              scale: 1,
              transition: { ...spring.celebrate, delay: seconds(T.code + i * stagger.item) },
            }}
          >
            {letter}
          </m.span>
        ))}
      </div>

      <In at={T.name} dir={dir} className="mt-3">
        <p className="text-3xl font-black text-cream">{view.name}</p>
      </In>
      <In at={T.line} dir={dir} className="mt-1">
        <p className="text-lg text-cream-muted">{view.line}</p>
      </In>

      <ul className="mt-8 flex flex-col gap-4" aria-hidden="true">
        {view.axes.map((a, i) => {
          const row = axisRow(a)
          return (
            <In
              key={a.axis}
              as="li"
              at={T.axes + i * stagger.item}
              dir={dir}
              className="flex flex-col gap-1.5"
              data-axis={a.axis}
              data-axis-step={row.step}
            >
              <div className="flex justify-between text-xs font-bold">
                <span className={row.step < 2 ? 'text-lavender' : 'text-cream-muted'}>
                  {row.low}
                </span>
                <span className={row.step >= 2 ? 'text-lavender' : 'text-cream-muted'}>
                  {row.high}
                </span>
              </div>
              <div className="relative h-1 rounded-full bg-cream-line">
                <span
                  className={cn(
                    'absolute top-1/2 size-3 -translate-1/2 rounded-full bg-lavender',
                    DOT[row.step],
                  )}
                />
              </div>
            </In>
          )
        })}
      </ul>

      <div className="flex-1" />

      <In at={T.cards} dir={dir} className="mt-8 grid">
        <Button variant="accent" size="lg" onClick={onCards}>
          {quizCopy.resultToCards.text}
        </Button>
      </In>
      <In at={T.compare} dir={dir} className="mt-2 grid">
        <Button variant="secondary" onClick={onHasData}>
          {quizCopy.resultHasData.text}
        </Button>
      </In>
      <In at={T.compare} dir={dir} className="mt-2 flex justify-center">
        <Button variant="ghost" onClick={onRetake}>
          {quizCopy.resultRetake.text}
        </Button>
      </In>
    </QuizPage>
  )
}
