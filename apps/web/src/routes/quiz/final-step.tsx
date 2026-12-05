import { act3Copy } from '@unwrapped/content/copy/act3'
import { optinCopy } from '@unwrapped/content/copy/optin'
import { quizCopy } from '@unwrapped/content/copy/quiz'
import { AnimatePresence, m } from 'motion/react'
import { useId, useRef, useState } from 'react'

import { useStore } from '@/data/store'
import { clipGraphemes, graphemeCount } from '@/stories/act3/common/text'
import { fill } from '@/stories/common/format'
import { Headline } from '@/stories/common/headline'
import { starterCaret, STARTERS } from '@/stories/act3/03-bring-question/model'
import { stagger, transition } from '@/styles/motion'
import { Button, Checkbox, Input, Progress } from '@/ui'

import { phraseBreaks, progressLabel, T, TOTAL } from './model'
import { type Direction, In, QuizPage, TITLE, TITLE_BOX } from './page'
import { QUESTION_MAX, sendToWall } from './submit'

type Status =
  | { kind: 'idle' }
  | { kind: 'sending' }
  /** Already on the wall (sent, or a 409 said it is queued): pressing again just moves on. */
  | { kind: 'queued'; detail: string | null }
  | { kind: 'failed'; detail: string | null }

export interface FinalStepProps {
  dir: Direction
  initial: string
  /** Done: the question (null when skipped or empty). */
  onDone: (question: string | null) => void
}

/**
 * Q13 (storyboard §Q13): the question you would bring, with the three starters of 3.3. Nothing is
 * sent unless the wall box is ticked; a 409 or 429 shows the server's detail and stays here.
 */
export function FinalStep({ dir, initial, onDone }: FinalStepProps) {
  const [question, setQuestion] = useState(initial)
  const [toWall, setToWall] = useState(false)
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const wallOpen = useStore((s) => s.backend.features.questions)
  const input = useRef<HTMLInputElement>(null)
  const inputId = useId()
  const typed = question.trim().length > 0
  const sending = status.kind === 'sending'
  const label = progressLabel(TOTAL, TOTAL)

  const change = (value: string) => {
    setQuestion(graphemeCount(value) > QUESTION_MAX ? clipGraphemes(value, QUESTION_MAX) : value)
    if (status.kind !== 'idle' && status.kind !== 'sending') setStatus({ kind: 'idle' })
  }

  const insertStarter = (starter: string) => {
    const next = question ? `${question}${starter}` : starter
    change(next)
    const caret = (question ? question.length : 0) + starterCaret(starter)
    requestAnimationFrame(() => {
      input.current?.focus()
      input.current?.setSelectionRange(caret, caret)
    })
  }

  const submit = async () => {
    if (sending) return
    const text = typed ? question.trim() : null
    if (!text || !toWall || !wallOpen || status.kind === 'queued') return onDone(text)
    setStatus({ kind: 'sending' })
    const r = await sendToWall(text)
    if (r.kind === 'sent' || r.kind === 'off') return onDone(text)
    if (r.kind === 'duplicate') setStatus({ kind: 'queued', detail: r.detail })
    else setStatus({ kind: 'failed', detail: r.detail })
  }

  const detail = status.kind === 'queued' || status.kind === 'failed' ? status.detail : null

  return (
    <QuizPage dir={dir} label="q13">
      <Progress value={100} tone="lavender" aria-label={label} aria-valuetext={label}>
        <span className="text-sm font-bold text-cream tabular-nums" data-progress>
          {label}
        </span>
      </Progress>

      <In at={T.prompt} dir={dir} className="mt-10">
        <div className={TITLE_BOX}>
          <Headline as="h2" size="text-2xl" className={TITLE}>
            {phraseBreaks(quizCopy.q13.text)}
          </Headline>
        </div>
      </In>

      <In at={T.input} dir={dir} className="mt-8">
        <label htmlFor={inputId} className="sr-only">
          {act3Copy.questionPlaceholder.text}
        </label>
        <Input
          ref={input}
          id={inputId}
          value={question}
          placeholder={act3Copy.questionPlaceholder.text}
          disabled={sending}
          autoComplete="off"
          enterKeyHint="done"
          onChange={(e) => change(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
          }}
        />
      </In>

      <m.div
        className="mt-3 flex flex-wrap gap-2"
        animate={{ opacity: typed ? 0 : 1 }}
        transition={typed ? transition.exitFast : transition.ui}
        inert={typed}
        aria-hidden={typed}
      >
        {STARTERS.map((starter, i) => (
          <In key={starter} at={T.starters + i * stagger.item} dir={dir}>
            <Button variant="secondary" size="md" onClick={() => insertStarter(starter)}>
              {starter}
            </Button>
          </In>
        ))}
      </m.div>

      <AnimatePresence>
        {typed && wallOpen ? (
          <m.div
            key="wall"
            className="mt-2 flex flex-col gap-1"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: transition.exitFast }}
            transition={transition.ui}
          >
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-base font-bold text-cream">
              <Checkbox
                checked={toWall}
                disabled={sending}
                onCheckedChange={(on) => {
                  setToWall(on)
                  if (status.kind === 'failed') setStatus({ kind: 'idle' })
                }}
              />
              {act3Copy.wallOptIn.text}
            </label>
            {toWall ? (
              <p className="text-sm text-cream-muted">
                {fill(optinCopy.uploads.text, { fields: optinCopy.wallFields.text })}
                {' · '}
                {optinCopy.wallReviewed.text}
                {' · '}
                {optinCopy.keepUntilEvent.text}
              </p>
            ) : null}
          </m.div>
        ) : null}
      </AnimatePresence>

      {detail ? (
        <p role="alert" className="mt-3 text-sm font-bold text-signal" data-problem>
          {detail}
        </p>
      ) : null}

      <div className="flex-1" />

      {/* Z4: skip on the left, the result on the right. */}
      <In at={T.submit} dir={dir} className="mt-6 flex items-center gap-3">
        <Button variant="ghost" disabled={sending} onClick={() => onDone(null)}>
          {quizCopy.q13Skip.text}
        </Button>
        <div className="grid flex-1">
          <Button variant="accent" size="lg" disabled={sending} onClick={() => void submit()}>
            {quizCopy.submit.text}
          </Button>
        </div>
      </In>
    </QuizPage>
  )
}
