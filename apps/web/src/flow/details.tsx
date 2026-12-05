// The quiet 會讀什麼？ disclosure shared by F2 (GitHub) and F3's options (each module): a small
// muted trigger, and the 讀：／送： lines for people who want to check.

import { Collapsible as CollapsiblePrimitive } from '@base-ui/react/collapsible'
import { flowCopy } from '@unwrapped/content/copy/flow'

import { ChevronIcon, Collapsible, CollapsiblePanel } from '@/ui'

/**
 * A small muted link-like trigger, so several of them read as one repeated affordance under
 * their rows rather than as headings.
 */
function DetailsTrigger() {
  return (
    <CollapsiblePrimitive.Trigger
      data-legible
      className="group flex min-h-11 w-fit cursor-pointer items-center gap-1 rounded-md text-sm font-medium text-cream-muted focus-ring motion-state hover:text-celestial"
    >
      {flowCopy.moduleDetails.text}
      <span
        aria-hidden="true"
        className="flex shrink-0 transition-transform duration-ui ease-enter group-data-panel-open:rotate-180 [&_svg]:size-4"
      >
        <ChevronIcon />
      </span>
    </CollapsiblePrimitive.Trigger>
  )
}

export function Details({ reads, sends }: { reads: string; sends: string }) {
  return (
    <Collapsible>
      <DetailsTrigger />
      <CollapsiblePanel>
        <div data-legible className="flex flex-col gap-1 pb-1 text-sm">
          <p>{reads}</p>
          <p>{sends}</p>
        </div>
      </CollapsiblePanel>
    </Collapsible>
  )
}
