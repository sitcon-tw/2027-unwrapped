import { m, useTransform } from 'motion/react'
import { type ReactNode, useEffect, useState } from 'react'

import { progressWindow } from '@/stories/engine/timeline'
import { duration, scale as scaleToken, spring, springEase, stagger, timing } from '@/styles/motion'
import { CheckIcon, CloseIcon, cn } from '@/ui'

import { Reveal } from './reveal'
import { useLocalProgress, useStoryTimeline } from './timeline-context'
import { useEnterExit } from './use-enter-exit'

/**
 * Reveal-phase beat timings (ms) for a guess-then-reveal quiz:
 * - 0 → answerAt: Beat 1 — your pick locks in alone so you feel "I chose this".
 * - answerAt → exitAt: Beat 2 — the actual answer is marked alongside your pick.
 * - exitAt → revealAt: Quiz fades out cleanly before the detailed reveal enters.
 */
export const GUESS_REVEAL = {
  /** Beat 1 length: hold the user's pick alone before revealing the answer. */
  answerAt: 600,
  /** When the quiz starts fading out (after holding the verdict for 1000ms). */
  exitAt: 1600,
  /** When the detailed reveal starts entering after the quiz finishes fading out. */
  revealAt: 1600 + duration.exit,
} as const

/** Unpicked options step back during Beat 1 so the user's pick pops forward. */
const PICK_DIMMED = 0.55
/** A wrong pick stays clearly visible in Beat 2 so you can compare it with the answer. */
const WRONG_PICK_DIMMED = 0.72
/** Unpicked wrong options dim further in Beat 2. */
const UNPICKED_WRONG_DIMMED = 0.3
/** Subtle lift for the locked-in pick and the revealed answer (no overshoot). */
const LIFT_SCALE = 1.03
/** Extra subtle lift when your pick was right. */
const CORRECT_SCALE = 1.04

const calmEase = springEase(spring.calm)

export interface GuessOption {
  id: string
  label: ReactNode
}

export interface GuessResult {
  chosen: string
  correct: boolean
}

export interface GuessThenRevealProps {
  /** Accessible name of the option group (the question). */
  label: string
  options: readonly GuessOption[]
  answerId: string
  /** StoryProps.onInteractiveDone: the player then plays the reveal phase. */
  onDone: () => void
  /** Called once with the guess, before onDone. */
  onGuess?: (result: GuessResult) => void
  /** First option's enter start, ms into the main phase. */
  at?: number
  /** Content shown in the reveal phase, after `GUESS_REVEAL.answerAt`. */
  children?: (result: GuessResult) => ReactNode
  className?: string
}

type OptionState = 'idle' | 'picked' | 'correct' | 'answer' | 'wrong' | 'dimmed'

function optionState(
  decided: boolean,
  answerShown: boolean,
  picked: boolean,
  isAnswer: boolean,
): OptionState {
  if (!decided) return 'idle'
  if (!answerShown) return picked ? 'picked' : 'idle'
  if (isAnswer) return picked ? 'correct' : 'answer'
  return picked ? 'wrong' : 'dimmed'
}

function Option({
  option,
  index,
  at,
  decided,
  answerShown,
  picked,
  isAnswer,
  onPick,
}: {
  option: GuessOption
  index: number
  at: number
  /** A guess has been made. */
  decided: boolean
  /** Beat 2 has begun: the actual answer is now revealed. */
  answerShown: boolean
  picked: boolean
  isAnswer: boolean
  onPick: () => void
}) {
  const { reducedMotion } = useStoryTimeline()
  const enter = useEnterExit({ at: at + index * stagger.item })
  // Beat 1 (0 → answerAt): the user's pick locks in with lavender + lift; others step back.
  // Beat 2 (answerAt → exitAt): the answer highlights in celestial + check; a wrong pick stays
  // clearly visible with × so you can compare what you chose with the answer. No shake (§12).
  const pickSettle = useLocalProgress(
    0,
    reducedMotion ? duration.crossfade : duration.exit,
    'reveal',
  )
  const pickPop = useLocalProgress(0, reducedMotion ? 0 : duration.ui, 'reveal')
  const answerSettle = useLocalProgress(
    GUESS_REVEAL.answerAt,
    reducedMotion ? duration.crossfade : duration.ui,
    'reveal',
  )

  const opacity = useTransform(() => {
    const base = enter.opacity.get()
    const p = pickSettle.get()
    const a = answerSettle.get()
    if (!decided) return base
    const beat1 = picked ? 1 : 1 - (1 - PICK_DIMMED) * p
    const beat2Target = isAnswer ? 1 : picked ? WRONG_PICK_DIMMED : UNPICKED_WRONG_DIMMED
    return base * (beat1 + (beat2Target - beat1) * a)
  })

  const scale = useTransform(() => {
    const p = pickPop.get()
    const a = answerSettle.get()
    if (!decided || reducedMotion) return 1
    const pe = calmEase(p)
    const ae = calmEase(a)
    if (picked) {
      const beat1 = scaleToken.press + (LIFT_SCALE - scaleToken.press) * pe
      const beat2Target = isAnswer ? CORRECT_SCALE : 1
      return beat1 + (beat2Target - beat1) * ae
    }
    if (isAnswer) {
      return 1 + (LIFT_SCALE - 1) * ae
    }
    return 1
  })

  const state = optionState(decided, answerShown, picked, isAnswer)

  return (
    <m.button
      type="button"
      role="radio"
      aria-checked={picked}
      disabled={decided}
      onClick={onPick}
      data-state={state}
      style={{ opacity, y: enter.y, scale }}
      className={cn(
        'flex min-h-11 w-full motion-press items-center justify-between gap-2 rounded-lg border-2 px-4 py-3 text-left text-lg font-bold transition-colors duration-ui ease-enter focus-ring',
        state === 'correct' || state === 'answer'
          ? 'border-celestial bg-celestial-wash text-cream'
          : state === 'picked' || state === 'wrong'
            ? 'border-lavender bg-lavender-wash text-cream'
            : 'border-cream-line bg-cream-wash text-cream',
      )}
    >
      <span className="truncate">{option.label}</span>
      {state === 'picked' ? (
        <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-lavender" />
      ) : state === 'correct' || state === 'answer' ? (
        <span aria-hidden="true" className="size-5 shrink-0 text-celestial">
          <CheckIcon />
        </span>
      ) : state === 'wrong' ? (
        <span aria-hidden="true" className="size-5 shrink-0 text-lavender">
          <CloseIcon />
        </span>
      ) : null}
    </m.button>
  )
}

/**
 * Guess, then reveal: the interactive template for the month-guess and
 * command-playlist quizzes. Options enter in the main phase; a pick calls
 * `onDone()` and the player plays the reveal phase (progress split → 1):
 * Beat 1 locks in your choice, Beat 2 marks the answer alongside it, and
 * `children(result)` enters at Beat 2. Taps on the options never navigate
 * (`data-no-tap`).
 */
export function GuessThenReveal({
  label,
  options,
  answerId,
  onDone,
  onGuess,
  at = timing.firstEnter,
  children,
  className,
}: GuessThenRevealProps) {
  const [chosen, setChosen] = useState<string | null>(null)
  const { progress, spec } = useStoryTimeline()
  const answerAtProgress = progressWindow(spec, GUESS_REVEAL.answerAt, 0, 'reveal')[0]
  const [pastAnswerAt, setPastAnswerAt] = useState(() => progress.get() >= answerAtProgress)

  useEffect(() => {
    if (chosen === null) return
    return progress.on('change', (p) => setPastAnswerAt(p >= answerAtProgress))
  }, [chosen, progress, answerAtProgress])

  const answerShown = chosen !== null && pastAnswerAt

  const result = chosen === null ? null : { chosen, correct: chosen === answerId }

  const pick = (id: string) => {
    if (chosen !== null) return
    setChosen(id)
    onGuess?.({ chosen: id, correct: id === answerId })
    onDone()
  }

  return (
    <div className={className} data-no-tap>
      <div role="radiogroup" aria-label={label} className="flex flex-col gap-3">
        {options.map((option, i) => (
          <Option
            key={option.id}
            option={option}
            index={i}
            at={at}
            decided={chosen !== null}
            answerShown={answerShown}
            picked={chosen === option.id}
            isAnswer={option.id === answerId}
            onPick={() => pick(option.id)}
          />
        ))}
      </div>
      {result && children ? (
        <Reveal at={GUESS_REVEAL.answerAt} phase="reveal" className="mt-6">
          {children(result)}
        </Reveal>
      ) : null}
    </div>
  )
}
