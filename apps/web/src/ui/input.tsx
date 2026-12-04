import { Input as InputPrimitive } from '@base-ui/react/input'

import { cn } from './cn'

/** Shared look for text inputs and textareas. */
export const inputClasses = [
  'focus-ring motion-state w-full min-w-0 rounded-md border border-cream-line bg-cream-wash px-4 text-base text-cream',
  'placeholder:text-cream-faint hover:border-cream-muted focus-visible:border-celestial',
  'data-invalid:border-signal data-disabled:cursor-not-allowed data-disabled:opacity-40',
]

/** 16px text so iOS never zooms on focus. */
function Input({ className, ...props }: InputPrimitive.Props) {
  return (
    <InputPrimitive
      data-slot="input"
      className={cn(inputClasses, 'min-h-12 py-2', className)}
      {...props}
    />
  )
}

export { Input }
