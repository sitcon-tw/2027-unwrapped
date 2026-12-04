import { Checkbox as CheckboxPrimitive } from '@base-ui/react/checkbox'

import { cn } from './cn'
import { CheckIcon } from './icons'

/** 24px box with a 44px hit halo. Checked = Celestial with a navy tick. */
function Checkbox({ className, ...props }: CheckboxPrimitive.Root.Props) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        'relative inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm border-2 border-cream-faint focus-ring motion-state',
        'after:absolute after:-inset-2.5',
        'hover:border-cream data-checked:border-celestial data-checked:bg-celestial data-checked:text-navy',
        'data-disabled:cursor-not-allowed data-disabled:opacity-40',
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator data-slot="checkbox-indicator" className="flex motion-pop">
        <CheckIcon className="size-4.5" strokeWidth={3} />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
