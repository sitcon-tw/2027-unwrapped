import { Toggle as TogglePrimitive } from '@base-ui/react/toggle'

import { cn } from './cn'

/** Pressable chip for module opt-ins. Pressed = Lavender. */
function Toggle({ className, ...props }: TogglePrimitive.Props) {
  return (
    <TogglePrimitive
      data-slot="toggle"
      className={cn(
        'inline-flex min-h-11 motion-press cursor-pointer items-center justify-center gap-2 rounded-full border px-4 text-sm font-bold focus-ring select-none',
        'border-cream-line text-cream-muted hover:border-cream-muted hover:text-cream',
        'data-pressed:border-lavender data-pressed:bg-lavender data-pressed:text-navy',
        'data-disabled:cursor-not-allowed data-disabled:opacity-40',
        '[&_svg]:size-4 [&_svg]:shrink-0',
        className,
      )}
      {...props}
    />
  )
}

export { Toggle }
