import { Toast as ToastPrimitive } from '@base-ui/react/toast'
import type { ReactNode } from 'react'

import { timing } from '@/styles/motion'

import { cn } from './cn'

/**
 * Toasts ("copied" and friends). Mount <ToastProvider> once (AppProviders
 * does); call `useToast().add({ title })` anywhere below it.
 */
function ToastProvider({ children, ...props }: ToastPrimitive.Provider.Props) {
  return (
    <ToastPrimitive.Provider timeout={timing.toast} limit={3} {...props}>
      {children}
      <ToastViewport />
    </ToastPrimitive.Provider>
  )
}

const useToast = ToastPrimitive.useToastManager

function ToastViewport() {
  const { toasts } = ToastPrimitive.useToastManager()
  return (
    <ToastPrimitive.Portal>
      <ToastPrimitive.Viewport
        data-slot="toast-viewport"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-60 flex flex-col items-center px-safe-4 pb-safe-6"
      >
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} />
        ))}
      </ToastPrimitive.Viewport>
    </ToastPrimitive.Portal>
  )
}

function ToastItem({ toast }: { toast: ToastPrimitive.Root.ToastObject }) {
  return (
    <ToastPrimitive.Root
      toast={toast}
      data-slot="toast"
      className={cn(
        'pointer-events-auto absolute bottom-0 flex min-h-11 motion-toast items-center gap-3 rounded-full',
        'border border-cream-line bg-cream px-5 py-2 text-navy select-none',
      )}
    >
      <ToastPrimitive.Content className="flex items-center gap-2">
        <ToastPrimitive.Title className="text-sm font-bold" />
        <ToastPrimitive.Description className="text-sm text-navy" />
      </ToastPrimitive.Content>
    </ToastPrimitive.Root>
  )
}

function ToastIcon({ children }: { children: ReactNode }) {
  return <span className="flex size-5 items-center justify-center [&_svg]:size-5">{children}</span>
}

export { ToastIcon, ToastProvider, useToast }
