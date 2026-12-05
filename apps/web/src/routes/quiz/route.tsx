import { createRoute, useNavigate } from '@tanstack/react-router'
import { quizCopy } from '@unwrapped/content/copy/quiz'
import { newQuizSeed, type OptionLetter } from '@unwrapped/model'
import { AnimatePresence } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'

import { rootRoute } from '@/app/root-route'
import { store, updateSlice, useStore } from '@/data/store'
import { FlowFrame, useFlowScene } from '@/flow/ui'
import { Button } from '@/ui'

import { FinalStep } from './final-step'
import { nextStep, previousStep, quizScene, result, type Step } from './model'
import { type Direction, In, QuizPage } from './page'
import { QuestionStep } from './question-step'
import { ResultStep } from './result-step'

const stepKey = (s: Step): string => (s.kind === 'question' ? `q${s.n}` : s.kind)

/**
 * /quiz (storyboard §Q): the "42 questions" intro, twelve scored questions, the free question
 * 13 and the quiz edition persona. Answers go to the store's quiz slice as they are picked
 * (question number 1..12 → a..d); the result lands in `quiz.result`, which the cards and, for
 * people who paste data later, story 2.5 read.
 */
export function QuizFlow() {
  const navigate = useNavigate()
  const saved = useStore((s) => s.quiz.result)
  const answers = useStore((s) => s.quiz.answers)
  const [seed, setSeed] = useState(() => saved?.seed ?? newQuizSeed())
  const [step, setStep] = useState<Step>(() => (saved ? { kind: 'result' } : { kind: 'intro' }))
  const [dir, setDir] = useState<Direction>(1)
  const [revealed, setRevealed] = useState(false)

  // A fresh visit without a result starts a fresh quiz.
  useEffect(() => {
    if (!store.getState().quiz.result) updateSlice('quiz', { answers: {} })
  }, [])

  const formed = step.kind === 'result'
  const scene = useMemo(() => quizScene(answers, formed), [answers, formed])
  useFlowScene(scene)

  const go = (next: Step, d: Direction) => {
    setDir(d)
    if (next.kind === 'question' && next.n > 1) setRevealed(true)
    setStep(next)
  }

  const answer = (n: number, letter: OptionLetter) =>
    updateSlice('quiz', (q) => ({ answers: { ...q.answers, [n]: letter } }))

  const finish = (question: string | null) => {
    const r = result(store.getState().quiz.answers, question, seed)
    if (!r) return
    updateSlice('quiz', { result: r })
    // Card C shows question 13 for quiz-only people; with data, 3.3 keeps its own question.
    if (!store.getState().payload.payload) updateSlice('selections', { question })
    go({ kind: 'result' }, 1)
  }

  const retake = () => {
    updateSlice('quiz', { answers: {}, result: null })
    setSeed(newQuizSeed())
    setRevealed(false)
    go({ kind: 'intro' }, -1)
  }

  let page
  if (step.kind === 'intro') {
    page = (
      <QuizPage key="intro" dir={dir} label="intro">
        <In at={0} dir={dir} className="mt-4">
          <h1 className="text-lg font-bold text-cream-muted">{quizCopy.introTitle.text}</h1>
        </In>
        <div className="flex flex-1 items-center">
          <In at={120} dir={dir}>
            <p className="text-6xl font-black tracking-tight text-cream" data-intro-count>
              {quizCopy.introCount.text}
            </p>
          </In>
        </div>
        <In at={400} dir={dir} className="grid">
          <Button variant="accent" size="lg" onClick={() => go({ kind: 'question', n: 1 }, 1)}>
            {quizCopy.introStart.text}
          </Button>
        </In>
      </QuizPage>
    )
  } else if (step.kind === 'question') {
    page = (
      <QuestionStep
        key={stepKey(step)}
        n={step.n}
        seed={seed}
        dir={dir}
        revealed={revealed}
        answer={answers[step.n] as OptionLetter | undefined}
        onAnswer={answer}
        onNext={(n) => go(nextStep(n), 1)}
        onBack={(n) => go(previousStep(n), -1)}
      />
    )
  } else if (step.kind === 'final') {
    page = <FinalStep key="final" dir={dir} initial="" onDone={finish} />
  } else {
    page = saved ? (
      <ResultStep
        key="result"
        result={saved}
        dir={dir}
        onCards={() => void navigate({ to: '/cards' })}
        onHasData={() => void navigate({ to: '/start' })}
        onRetake={retake}
      />
    ) : null
  }

  return (
    <FlowFrame route="quiz">
      <AnimatePresence mode="wait" initial={false}>
        {page}
      </AnimatePresence>
    </FlowFrame>
  )
}

export const quizRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/quiz',
  component: QuizFlow,
})
