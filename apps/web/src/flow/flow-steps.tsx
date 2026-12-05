// The deal, said once and then kept in view: ① pick what to look back on, ② hand it to your
// agent (raw data stays on your computer), ③ paste the string back. One component, three
// densities: `intro` opens F2 and explains; `compact` is the labelled step indicator of F3–F4;
// `home` is the short strip under home's call to action (storyboard F1–F4).

import { flowCopy } from '@unwrapped/content/copy/flow'
import type { ReactNode } from 'react'

import { CheckIcon, cn } from '@/ui'

import { ChecklistIcon, GiftIcon, LaptopIcon, LockIcon } from './flow-icons'

type Step = 1 | 2 | 3
type Variant = 'intro' | 'compact' | 'home'

const STEPS = [
  { n: 1, label: flowCopy.step1.text, Icon: ChecklistIcon },
  { n: 2, label: flowCopy.step2.text, Icon: LaptopIcon },
  { n: 3, label: flowCopy.step3.text, Icon: GiftIcon },
] as const

const RING: Record<Variant, string> = {
  intro: 'size-12 [&_svg]:size-6',
  compact: 'size-8 text-sm [&_svg]:size-4',
  home: 'size-10 [&_svg]:size-5',
}

/** The hairline from the previous step's ring to this one, through the ring centres. */
const LINK: Record<Variant, string> = {
  intro: 'top-6',
  compact: 'top-4',
  home: 'top-5',
}

export function FlowSteps({
  variant,
  current,
  className,
}: {
  variant: Variant
  /** The step this page is (F2 = 1, F3 = 2, F4 = 3); home has none. */
  current?: Step
  className?: string
}) {
  return (
    <ol
      aria-label={flowCopy.stepsLabel.text}
      data-legible
      data-flow-steps={variant}
      className={cn('grid grid-cols-3 gap-2', className)}
    >
      {STEPS.map(({ n, label, Icon }) => {
        const state =
          current === undefined ? 'idle' : n < current ? 'done' : n === current ? 'now' : 'next'
        return (
          <li
            key={n}
            aria-current={state === 'now' ? 'step' : undefined}
            data-state={state}
            className="relative flex flex-col items-center gap-2 text-center"
          >
            {n > 1 && (
              <span
                aria-hidden="true"
                className={cn(
                  'absolute right-1/2 h-px w-full',
                  LINK[variant],
                  state === 'done' || state === 'now' ? 'bg-cream-muted' : 'bg-cream-line',
                )}
              />
            )}
            <span
              aria-hidden="true"
              className={cn(
                'relative flex items-center justify-center rounded-full border bg-navy font-bold tabular-nums motion-state',
                RING[variant],
                state === 'now' && 'border-2 border-orbit text-celestial',
                state === 'done' && 'border-cream-muted text-cream',
                state === 'next' && 'border-cream-line text-cream-muted',
                state === 'idle' && 'border-cream-line text-cream',
              )}
            >
              {variant === 'compact' ? state === 'done' ? <CheckIcon /> : n : <Icon />}
            </span>
            <span
              className={cn(
                'flex flex-col gap-1',
                variant === 'intro' ? 'text-sm' : 'text-xs',
                state === 'now' || state === 'idle' ? 'font-bold text-cream' : 'text-cream-muted',
              )}
            >
              <span>
                {variant !== 'compact' && <span className="tabular-nums">{`${n}. `}</span>}
                {label}
              </span>
              {variant === 'intro' && <StepNote step={n} />}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/** Intro only: the privacy promise sits on ②, where the worry arises; ③ names the payoff. */
function StepNote({ step }: { step: Step }): ReactNode {
  if (step === 2) {
    return (
      <span className="flex items-start justify-center gap-1 text-xs font-medium text-celestial">
        <LockIcon className="mt-0.5 size-3.5 shrink-0" />
        {flowCopy.homePrivacy.text}
      </span>
    )
  }
  if (step === 3) {
    return <span className="text-xs font-medium text-cream-muted">{flowCopy.step3Payoff.text}</span>
  }
  return null
}

/**
 * The step's actions, inline at the end of the content until U1a's ActionBar lands. The aside
 * (e.g. the story count) takes its own line, so it can never run into the buttons.
 */
export function FlowActions({ aside, children }: { aside?: ReactNode; children: ReactNode }) {
  return (
    <div data-legible className="mt-8 flex flex-col gap-2 pb-2">
      {aside}
      <div className="flex items-center gap-3">{children}</div>
    </div>
  )
}
