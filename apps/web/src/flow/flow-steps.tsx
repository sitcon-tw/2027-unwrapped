// The deal, said once and then kept in view: ① your GitHub, ② paste to your agent (it runs only
// on your computer), ③ paste the string back. One component, two densities: `home` is the strip
// under home's call to action, with icons and the privacy note on ②; `compact` is the labelled
// step indicator of F2–F4 (storyboard F1–F4).

import { flowCopy } from '@unwrapped/content/copy/flow'
import type { ReactNode } from 'react'

import { CheckIcon, cn } from '@/ui'

import { AtIcon, GiftIcon, LaptopIcon, LockIcon } from './flow-icons'
import { ActionBar, Enter } from './ui'

type Step = 1 | 2 | 3
type Variant = 'compact' | 'home'

const STEPS = [
  { n: 1, label: flowCopy.step1.text, Icon: AtIcon },
  { n: 2, label: flowCopy.step2.text, Icon: LaptopIcon },
  { n: 3, label: flowCopy.step3.text, Icon: GiftIcon },
] as const

const RING: Record<Variant, string> = {
  compact: 'size-8 text-sm [&_svg]:size-4',
  home: 'size-10 [&_svg]:size-5',
}

/** The hairline from the previous step's ring to this one, through the ring centres. */
const LINK: Record<Variant, string> = {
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
                'flex flex-col gap-1 text-xs',
                state === 'now' || state === 'idle' ? 'font-bold text-cream' : 'text-cream-muted',
              )}
            >
              <span>
                {variant !== 'compact' && <span className="tabular-nums">{`${n}. `}</span>}
                {label}
              </span>
              {variant === 'home' && n === 2 && <PrivacyNote />}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/** Home only: the privacy promise sits on ②, where the worry arises. */
function PrivacyNote() {
  return (
    <span className="flex items-start justify-center gap-1 font-medium text-celestial">
      <LockIcon className="mt-0.5 size-3.5 shrink-0" />
      {flowCopy.step2Note.text}
    </span>
  )
}

/**
 * The step's bottom bar: U1a's ActionBar, entering at its storyboard time. The Enter wrapper is
 * the sticky box (an ActionBar nested in a wrapper of its own height could not stick), so the bar
 * still sits at the foot of the screen on a long step and at the foot of the column on a short one.
 */
export function StepBar({
  at,
  aside,
  children,
}: {
  at: number
  aside?: ReactNode
  children: ReactNode
}) {
  return (
    // The bar's top margin moves to the wrapper: inside it, it would be a transparent strip above
    // the fade that catches taps meant for the content showing through.
    <Enter at={at} className="sticky bottom-0 z-10 mt-6">
      <ActionBar aside={aside} className="mt-0">
        {children}
      </ActionBar>
    </Enter>
  )
}
