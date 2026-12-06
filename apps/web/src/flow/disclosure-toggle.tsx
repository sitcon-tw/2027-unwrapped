import { Collapsible as CollapsiblePrimitive } from '@base-ui/react/collapsible'
import type { ReactNode } from 'react'

import { Button, ChevronIcon, cn } from '@/ui'

/**
 * F3's one look for 「打開看更多」: a quiet ghost pill with a chevron that flips when open. Both
 * the prompt preview and the module options use it, so the two never read as different kinds of
 * control. Must sit inside a Collapsible root.
 */
export function DisclosureToggle({
  open,
  children,
  ...rest
}: {
  open: boolean
  children: ReactNode
  'data-options-toggle'?: boolean
  'data-show-prompt'?: boolean
}) {
  return (
    <CollapsiblePrimitive.Trigger render={<Button variant="ghost" />} {...rest}>
      {children}
      <span
        aria-hidden="true"
        className={cn(
          'flex shrink-0 transition-transform duration-ui ease-enter',
          open && 'rotate-180',
        )}
      >
        <ChevronIcon />
      </span>
    </CollapsiblePrimitive.Trigger>
  )
}
