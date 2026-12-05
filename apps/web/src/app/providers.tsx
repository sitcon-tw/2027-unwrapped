import type { ReactNode } from 'react'

import { ToastProvider } from '@/ui'

import { MotionProvider } from './motion-features'
import { ReducedMotionProvider } from './reduced-motion'

/** Everything every screen can rely on. Mounted once, around the router. */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ReducedMotionProvider>
      <MotionProvider>
        {/* No TooltipProvider: no shipped screen has a tooltip, and its floating-ui code would
            cost the home page ~10 KB gzip (D2 budget). A Tooltip works without one. */}
        <ToastProvider>{children}</ToastProvider>
      </MotionProvider>
    </ReducedMotionProvider>
  )
}
