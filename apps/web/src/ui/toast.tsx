import { Toast as ToastPrimitive } from '@base-ui/react/toast'
import { lazy, type ReactNode, Suspense } from 'react'

import { timing } from '@/styles/motion'

/** The toast list's chunk; call it ahead of time to have the first toast appear at once. */
export const preloadToastViewport = () => import('./toast-viewport')

const ToastViewport = lazy(() => preloadToastViewport().then((m) => ({ default: m.ToastViewport })))

/**
 * Toasts ("copied" and friends). Mount <ToastProvider> once (AppProviders
 * does); call `useToast().add({ title })` anywhere below it.
 */
function ToastProvider({ children, ...props }: ToastPrimitive.Provider.Props) {
  return (
    <ToastPrimitive.Provider timeout={timing.toast} limit={3} {...props}>
      {children}
      <ToastViewportGate />
    </ToastPrimitive.Provider>
  )
}

const useToast = ToastPrimitive.useToastManager

/** Loads the toast list only once there is a toast to show. */
function ToastViewportGate() {
  const { toasts } = ToastPrimitive.useToastManager()
  if (toasts.length === 0) return null
  return (
    <Suspense fallback={null}>
      <ToastViewport />
    </Suspense>
  )
}

function ToastIcon({ children }: { children: ReactNode }) {
  return <span className="flex size-5 items-center justify-center [&_svg]:size-5">{children}</span>
}

export { ToastIcon, ToastProvider, useToast }
