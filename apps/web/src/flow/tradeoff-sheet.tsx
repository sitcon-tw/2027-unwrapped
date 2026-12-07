import { flowCopy } from '@unwrapped/content/copy/flow'
import type { ComponentType, ReactNode } from 'react'

import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerTitle,
} from '@/ui'
import { useDesktop } from '@/ui/use-desktop'

/** Every second-best path the flow offers, each with its own sheet. */
export type Tradeoff = 'skip-local' | 'terminal' | 'github-public' | 'web-memory'

interface TradeoffCopy {
  title: string
  lead: string
  /** What this path leaves out, two or three lines. */
  misses: readonly string[]
  /** Where the full version is. */
  advice: string
  /** Take this path anyway (the second, deliberate tap). */
  confirm: string
  /** Go back to the better path: the default. */
  cancel: string
}

const c = flowCopy

export const TRADEOFFS: Record<Tradeoff, TradeoffCopy> = {
  'skip-local': {
    title: c.tradeoffSkipLocalTitle.text,
    lead: c.tradeoffSkipLocalLead.text,
    misses: [
      c.tradeoffSkipLocalMiss1.text,
      c.tradeoffSkipLocalMiss2.text,
      c.tradeoffSkipLocalMiss3.text,
    ],
    advice: c.tradeoffSkipLocalAdvice.text,
    confirm: c.tradeoffSkipLocalConfirm.text,
    cancel: c.tradeoffSkipLocalCancel.text,
  },
  terminal: {
    title: c.tradeoffTerminalTitle.text,
    lead: c.tradeoffTerminalLead.text,
    misses: [c.tradeoffTerminalMiss1.text, c.tradeoffTerminalMiss2.text],
    advice: c.tradeoffTerminalAdvice.text,
    confirm: c.tradeoffTerminalConfirm.text,
    cancel: c.tradeoffTerminalCancel.text,
  },
  'github-public': {
    title: c.tradeoffPublicTitle.text,
    lead: c.tradeoffPublicLead.text,
    misses: [c.tradeoffPublicMiss1.text, c.tradeoffPublicMiss2.text, c.tradeoffPublicMiss3.text],
    advice: c.tradeoffPublicAdvice.text,
    confirm: c.tradeoffPublicConfirm.text,
    cancel: c.tradeoffPublicCancel.text,
  },
  'web-memory': {
    title: c.tradeoffMemoryTitle.text,
    lead: c.tradeoffMemoryLead.text,
    misses: [c.tradeoffMemoryMiss1.text, c.tradeoffMemoryMiss2.text, c.tradeoffMemoryMiss3.text],
    advice: c.tradeoffMemoryAdvice.text,
    confirm: c.tradeoffMemoryConfirm.text,
    cancel: c.tradeoffMemoryCancel.text,
  },
}

interface Parts {
  Title: ComponentType<{ children: ReactNode }>
  Description: ComponentType<{ children: ReactNode }>
  Footer: ComponentType<{ children: ReactNode }>
}

const SHEET: Parts = { Title: DrawerTitle, Description: DrawerDescription, Footer: DrawerFooter }
const DIALOG: Parts = { Title: DialogTitle, Description: DialogDescription, Footer: DialogFooter }

/**
 * The one way the flow offers a second-best path: before anything is given up, say what it
 * leaves out and where the full version is. The way back is the default (the accent button);
 * taking the path takes a second, deliberate tap. A bottom sheet on phones, a dialog on desktop,
 * as on home. `kind` picks the copy; the layout is the same for every path.
 */
export function TradeoffSheet({
  kind,
  open,
  onClose,
  onCancel,
  onConfirm,
}: {
  kind: Tradeoff
  open: boolean
  /** Dismissed (Escape, the backdrop, a swipe): nothing chosen, the sheet just closes. */
  onClose: () => void
  /** The accent button: the better path (it may act, e.g. start the GitHub sign-in). */
  onCancel: () => void
  /** The second-best path, taken on purpose. */
  onConfirm: () => void
}) {
  const desktop = useDesktop()
  const copy = TRADEOFFS[kind]
  const onOpenChange = (next: boolean) => {
    if (!next) onClose()
  }
  const body = ({ Title, Description, Footer }: Parts) => (
    <>
      <Title>{copy.title}</Title>
      <Description>{copy.lead}</Description>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-bold text-cream-muted">{c.tradeoffMissLabel.text}</p>
        <ul className="flex flex-col gap-2" data-tradeoff-misses>
          {copy.misses.map((miss) => (
            <li key={miss} className="flex gap-2 text-base text-pretty text-cream">
              <span
                aria-hidden="true"
                className="mt-2.5 size-1.5 shrink-0 rounded-full bg-signal"
              />
              <span>{miss}</span>
            </li>
          ))}
        </ul>
      </div>
      <p className="text-base font-bold text-pretty text-celestial">{copy.advice}</p>
      <Footer>
        <Button variant="ghost" onClick={onConfirm} data-tradeoff-confirm>
          {copy.confirm}
        </Button>
        <Button variant="accent" onClick={onCancel} data-tradeoff-cancel>
          {copy.cancel}
        </Button>
      </Footer>
    </>
  )
  if (desktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent data-sheet="tradeoff" data-tradeoff={kind} closeLabel={c.close.text}>
          {body(DIALOG)}
        </DialogContent>
      </Dialog>
    )
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent data-sheet="tradeoff" data-tradeoff={kind}>
        {body(SHEET)}
      </DrawerContent>
    </Drawer>
  )
}
