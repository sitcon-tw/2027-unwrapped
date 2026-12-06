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

interface Parts {
  Title: ComponentType<{ children: ReactNode }>
  Description: ComponentType<{ children: ReactNode }>
  Footer: ComponentType<{ children: ReactNode }>
}

const SHEET: Parts = { Title: DrawerTitle, Description: DrawerDescription, Footer: DrawerFooter }
const DIALOG: Parts = { Title: DialogTitle, Description: DialogDescription, Footer: DialogFooter }

/**
 * F3's 「跳過」 for someone with no agent: before anything is skipped, say what they lose (act 2
 * and the agent cards) and where the full year is (a computer, with an agent). The way back is
 * the default; skipping takes a second, deliberate tap. A bottom sheet on phones, a dialog on
 * desktop, as on home.
 */
export function SkipSheet({
  open,
  onCancel,
  onConfirm,
}: {
  open: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  const desktop = useDesktop()
  const onOpenChange = (next: boolean) => {
    if (!next) onCancel()
  }
  const body = ({ Title, Description, Footer }: Parts) => (
    <>
      <Title>{flowCopy.skipTitle.text}</Title>
      <Description>{flowCopy.skipBody.text}</Description>
      <p className="text-base font-bold text-pretty text-celestial">{flowCopy.skipAdvice.text}</p>
      <Footer>
        <Button variant="ghost" onClick={onConfirm} data-skip-confirm>
          {flowCopy.skipConfirm.text}
        </Button>
        <Button variant="accent" onClick={onCancel}>
          {flowCopy.skipCancel.text}
        </Button>
      </Footer>
    </>
  )
  if (desktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent data-sheet="skip" closeLabel={flowCopy.close.text}>
          {body(DIALOG)}
        </DialogContent>
      </Dialog>
    )
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent data-sheet="skip">{body(SHEET)}</DrawerContent>
    </Drawer>
  )
}
