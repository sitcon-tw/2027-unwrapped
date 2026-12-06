import { Toast as ToastPrimitive } from '@base-ui/react/toast'

import { cn } from './cn'

/**
 * The toast list. Its own chunk, loaded with the first toast (or while the home page is idle):
 * the portal, swipe-to-dismiss and item parts stay out of the home page's JS (D2 budget).
 */
export function ToastViewport() {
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
