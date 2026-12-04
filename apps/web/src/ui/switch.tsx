import { Switch as SwitchPrimitive } from '@base-ui/react/switch'

import { cn } from './cn'

/**
 * On/off for a module. The visible track is 28px tall; an invisible halo
 * brings the hit target to 44px.
 */
function Switch({ className, ...props }: SwitchPrimitive.Root.Props) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        'relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border border-cream-line bg-cream-wash p-0.5 focus-ring motion-state',
        'after:absolute after:-inset-2',
        'data-checked:border-orbit data-checked:bg-orbit',
        'data-disabled:cursor-not-allowed data-disabled:opacity-40',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="size-5.5 rounded-full bg-cream-muted transition-transform duration-micro ease-enter data-checked:translate-x-5 data-checked:bg-cream"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
