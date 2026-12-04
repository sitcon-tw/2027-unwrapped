import { Progress as ProgressPrimitive } from '@base-ui/react/progress'
import { cva, type VariantProps } from 'class-variance-authority'
import type { CSSProperties } from 'react'

import { cn } from './cn'

const fillVariants = cva('absolute inset-0 progress-fill rounded-full', {
  variants: {
    tone: {
      orbit: 'bg-orbit',
      lavender: 'bg-lavender',
      signal: 'bg-signal',
      cream: 'bg-cream',
    },
  },
  defaultVariants: { tone: 'orbit' },
})

type ProgressProps = Omit<ProgressPrimitive.Root.Props, 'value'> &
  VariantProps<typeof fillVariants> & {
    /** 0–100, or null for indeterminate. */
    value: number | null
  }

/**
 * Thin bar. The fill is scaled on X (transform only); the value reaches CSS
 * through --progress, never through width.
 */
function Progress({ className, value, tone, children, ...props }: ProgressProps) {
  const ratio = value === null ? 0 : Math.min(Math.max(value / 100, 0), 1)
  return (
    <ProgressPrimitive.Root
      data-slot="progress"
      value={value}
      className={cn('flex w-full flex-col gap-2', className)}
      {...props}
    >
      {children}
      <ProgressPrimitive.Track className="relative h-1 w-full overflow-hidden rounded-full bg-cream-line">
        <span
          aria-hidden="true"
          className={fillVariants({ tone })}
          style={{ '--progress': ratio } as CSSProperties}
        />
      </ProgressPrimitive.Track>
    </ProgressPrimitive.Root>
  )
}

function ProgressLabel({ className, ...props }: ProgressPrimitive.Label.Props) {
  return (
    <ProgressPrimitive.Label
      className={cn('text-sm font-medium text-cream-muted', className)}
      {...props}
    />
  )
}

function ProgressValue({ className, ...props }: ProgressPrimitive.Value.Props) {
  return (
    <ProgressPrimitive.Value
      className={cn('text-sm font-bold text-cream tabular-nums', className)}
      {...props}
    />
  )
}

export { Progress, ProgressLabel, ProgressValue, type ProgressProps }
