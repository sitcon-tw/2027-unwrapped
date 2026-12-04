import { Field as FieldPrimitive } from '@base-ui/react/field'

import { cn } from './cn'

function Field({ className, ...props }: FieldPrimitive.Root.Props) {
  return (
    <FieldPrimitive.Root
      data-slot="field"
      className={cn('flex w-full flex-col gap-2', className)}
      {...props}
    />
  )
}

function FieldLabel({ className, ...props }: FieldPrimitive.Label.Props) {
  return (
    <FieldPrimitive.Label
      data-slot="field-label"
      className={cn('text-sm font-bold text-cream data-disabled:opacity-40', className)}
      {...props}
    />
  )
}

function FieldDescription({ className, ...props }: FieldPrimitive.Description.Props) {
  return (
    <FieldPrimitive.Description
      data-slot="field-description"
      className={cn('text-sm text-cream-muted', className)}
      {...props}
    />
  )
}

/**
 * Label that wraps its own control (Switch, Checkbox) in one 44px row:
 * the whole row is the hit target. Put it inside <Field>.
 */
function FieldRow({
  className,
  spread = false,
  ...props
}: FieldPrimitive.Label.Props & {
  /** Push the control to the far edge (switch rows). */
  spread?: boolean
}) {
  return (
    <FieldPrimitive.Label
      data-slot="field-row"
      className={cn(
        'flex min-h-11 cursor-pointer items-center gap-4 text-base text-cream data-disabled:cursor-not-allowed data-disabled:text-cream-muted',
        spread && 'justify-between',
        className,
      )}
      {...props}
    />
  )
}

/** Validation message. Signal Pink reads as "look here", not as an alarm. */
function FieldError({ className, ...props }: FieldPrimitive.Error.Props) {
  return (
    <FieldPrimitive.Error
      data-slot="field-error"
      className={cn('motion-rise text-sm font-medium text-signal', className)}
      {...props}
    />
  )
}

export { Field, FieldDescription, FieldError, FieldLabel, FieldRow }
