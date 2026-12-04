import { m, useTransform } from 'motion/react'
import { type ReactNode, useState } from 'react'

import { cn } from '@/ui'
import { duration, stagger, timing } from '@/styles/motion'
import { interactiveTimeline } from '@/stories/engine/timeline'

import { Reveal } from './reveal'
import { useLocalProgress } from './timeline-context'
import { useEnterExit } from './use-enter-exit'

/** Opacity of the options that were not the answer, once a guess is made. */
const DIMMED = 0.4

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
  /** Content shown in the reveal phase, after `duration.holdBeforeAdvance`. */
  children?: (result: GuessResult) => ReactNode
  className?: string
}

function Option({
  option,
  index,
  at,
  decided,
  picked,
  isAnswer,
  onPick,
}: {
  option: GuessOption
  index: number
  at: number
  /** A guess has been made. */
  decided: boolean
  picked: boolean
  isAnswer: boolean
  onPick: () => void
}) {
  const enter = useEnterExit({ at: at + index * stagger.item })
  // After the guess: every option but the answer fades to 0.4; the answer
  // comes up from scale.heroFrom with an accent outline. No shake (§12).
  const settle = useLocalProgress(0, duration.exit, 'reveal')
  const answerIn = useEnterExit({ at: 0, phase: 'reveal', variant: 'hero', length: duration.exit })
  const dim = decided && !isAnswer
  const highlight = decided && isAnswer
  const opacity = useTransform(() => {
    const base = enter.opacity.get()
    const s = settle.get()
    return dim ? base * (1 - (1 - DIMMED) * s) : base
  })
  const scale = useTransform(() => {
    const a = answerIn.scale.get()
    return highlight ? a : 1
  })
  return (
    <m.button
      type="button"
      role="radio"
      aria-checked={picked}
      disabled={decided}
      onClick={onPick}
      style={{ opacity, y: enter.y, scale }}
      className={cn(
        'flex min-h-11 w-full motion-press items-center rounded-lg border px-4 py-3 text-left text-lg font-bold focus-ring',
        highlight ? 'border-cream text-cream' : 'border-cream-line bg-cream-wash text-cream',
      )}
    >
      {option.label}
    </m.button>
  )
}

/**
 * Guess, then reveal: the interactive template for the command-playlist quiz
 * and the MBTI comparison. Options enter in the main phase; a pick calls
 * `onDone()` and the player plays the reveal phase (progress split → 1), in
 * which the outcome settles and `children(result)` enters after the
 * hold. Taps on the options never navigate (`data-no-tap`).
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
            picked={chosen === option.id}
            isAnswer={option.id === answerId}
            onPick={() => pick(option.id)}
          />
        ))}
      </div>
      {result && children ? (
        <Reveal at={interactiveTimeline.holdMs} phase="reveal" className="mt-6">
          {children(result)}
        </Reveal>
      ) : null}
    </div>
  )
}
