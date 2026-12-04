import { Collapsible as CollapsiblePrimitive } from '@base-ui/react/collapsible'

import { cn } from './cn'
import { ChevronIcon } from './icons'

const Collapsible = CollapsiblePrimitive.Root

/** Full-width row with a chevron that turns when open. */
function CollapsibleTrigger({ className, children, ...props }: CollapsiblePrimitive.Trigger.Props) {
  return (
    <CollapsiblePrimitive.Trigger
      data-slot="collapsible-trigger"
      className={cn(
        'group flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-md py-2 text-left text-base font-bold text-cream focus-ring motion-state',
        'hover:text-celestial',
        className,
      )}
      {...props}
    >
      {children}
      <ChevronIcon className="size-5 shrink-0 text-cream-muted transition-transform duration-enter ease-enter group-data-panel-open:rotate-180" />
    </CollapsiblePrimitive.Trigger>
  )
}

/**
 * Revealed content (e.g. what the SC42 string decodes to). Animates opacity
 * and a short rise only: no height tween, per the transform/opacity rule.
 */
function CollapsiblePanel({ className, ...props }: CollapsiblePrimitive.Panel.Props) {
  return (
    <CollapsiblePrimitive.Panel
      data-slot="collapsible-panel"
      className={cn('motion-rise text-base text-cream-muted', className)}
      {...props}
    />
  )
}

export { Collapsible, CollapsiblePanel, CollapsibleTrigger }
