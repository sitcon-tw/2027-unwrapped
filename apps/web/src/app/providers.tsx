import type { ReactNode } from 'react'

import { ToastProvider, TooltipProvider } from '@/ui'

import { MotionProvider } from './motion-features'
import { ReducedMotionProvider } from './reduced-motion'

/** Everything every screen can rely on. Mounted once, around the router. */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ReducedMotionProvider>
      <MotionProvider>
        <TooltipProvider delay={300}>
          <ToastProvider>{children}</ToastProvider>
        </TooltipProvider>
      </MotionProvider>
    </ReducedMotionProvider>
  )
}
