import { Radio as RadioPrimitive } from '@base-ui/react/radio'
import { RadioGroup as RadioGroupPrimitive } from '@base-ui/react/radio-group'
import type { ReactNode } from 'react'

import { cn } from './cn'

function RadioGroup({ className, ...props }: RadioGroupPrimitive.Props) {
  return (
    <RadioGroupPrimitive
      data-slot="radio-group"
      className={cn('grid w-full gap-3', className)}
      {...props}
    />
  )
}

type RadioCardProps = RadioPrimitive.Root.Props & {
  /** Short visible label. */
  label: ReactNode
  /** Optional second line. */
  hint?: ReactNode
}

/**
 * Quiz answer as a large card. Selected = Lavender edge and wash, with the
 * KV ring mark filling in.
 */
function RadioCard({ className, label, hint, ...props }: RadioCardProps) {
  return (
    <RadioPrimitive.Root
      data-slot="radio-card"
      className={cn(
        'group flex min-h-16 w-full motion-press cursor-pointer items-center gap-4 rounded-lg border border-cream-line bg-cream-wash px-5 py-4 text-left focus-ring',
        'hover:border-cream-muted',
        'data-checked:border-lavender data-checked:bg-lavender-wash',
        'data-disabled:cursor-not-allowed data-disabled:opacity-40',
        className,
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className="flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-cream-faint motion-state group-data-checked:border-lavender"
      >
        <RadioPrimitive.Indicator className="size-3 motion-pop rounded-full bg-lavender" />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-lg font-bold text-cream">{label}</span>
        {hint ? <span className="text-sm text-cream-muted">{hint}</span> : null}
      </span>
    </RadioPrimitive.Root>
  )
}

export { RadioCard, RadioGroup, type RadioCardProps }
