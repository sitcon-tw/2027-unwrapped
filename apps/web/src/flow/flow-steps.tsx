// The deal, said once and then kept in view: ① your GitHub, ② paste to your agent (it runs only
// on your computer), ③ paste the string back. One component, two densities: `home` is the strip
// under home's call to action, with icons and the privacy note on ②; `compact` is the labelled
// step indicator of F2–F4 (storyboard F1–F4).

import { flowCopy } from '@unwrapped/content/copy/flow'
import type { ReactNode } from 'react'

import { CheckIcon, cn } from '@/ui'

import { AtIcon, GiftIcon, LaptopIcon } from './flow-icons'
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

/** The current ring waits for its line to fill before it lights (motion-state carries the colour). */
const RING_NOW = 'delay-(--duration-ui) motion-reduce:delay-0'

/** One of the compact ring's two stacked marks (the number, the check). */
const MARK =
  'absolute inset-0 flex items-center justify-center transition-opacity duration-crossfade ease-move motion-reduce:transition-none'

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
              // A track with a fill that grows from the previous ring towards this one; the ring
              // lights once the fill reaches it (RING_NOW), so advancing reads as one movement.
              <span
                aria-hidden="true"
                className={cn('absolute right-1/2 h-px w-full bg-cream-line', LINK[variant])}
              >
                <span
                  className={cn(
                    'block size-full origin-left bg-cream-muted transition-transform duration-ui ease-move motion-reduce:transition-none',
                    state === 'done' || state === 'now' ? 'scale-x-100' : 'scale-x-0',
                  )}
                />
              </span>
            )}
            <span
              aria-hidden="true"
              className={cn(
                'relative flex items-center justify-center rounded-full border bg-navy font-bold tabular-nums motion-state',
                RING[variant],
                state === 'now' && 'border-2 border-orbit text-celestial',
                state === 'now' && n > 1 && RING_NOW,
                state === 'done' && 'border-cream-muted text-cream',
                state === 'next' && 'border-cream-line text-cream-muted',
                state === 'idle' && 'border-cream-line text-cream',
              )}
            >
              {variant === 'compact' ? (
                // Number and check share the ring's centre and crossfade, so a step turning done
                // swaps its mark in place instead of jumping.
                <>
                  <span className={cn(MARK, state === 'done' ? 'opacity-0' : 'opacity-100')}>
                    {n}
                  </span>
                  <span className={cn(MARK, state === 'done' ? 'opacity-100' : 'opacity-0')}>
                    <CheckIcon />
                  </span>
                </>
              ) : (
                <Icon />
              )}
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
            </span>
          </li>
        )
      })}
    </ol>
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
