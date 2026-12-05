import { createRoute, lazyRouteComponent } from '@tanstack/react-router'

import { rootRoute } from '@/app/root-route'
import { preloadToastViewport } from '@/ui/toast'

const loadView = () => import('./view')

export const START_STEPS = ['modules', 'prompt', 'paste', 'data'] as const
export type StartStep = (typeof START_STEPS)[number]

export interface StartSearch {
  step?: StartStep
  mode?: 'no-agent'
  /** Switches carried through the GitHub round trip (`github,git,…`); read once, then dropped. */
  modules?: string
}

function validateSearch(raw: Record<string, unknown>): StartSearch {
  const out: StartSearch = {}
  if (typeof raw.step === 'string' && (START_STEPS as readonly string[]).includes(raw.step)) {
    out.step = raw.step as StartStep
  }
  if (raw.mode === 'no-agent') out.mode = 'no-agent'
  if (typeof raw.modules === 'string' && /^[a-z,]{0,64}$/.test(raw.modules)) {
    out.modules = raw.modules
  }
  return out
}

// F2–F5 are their own chunk (with the codec and the model): the home page ships only this
// route object, then fetches the chunk while idle so Start never waits on the network (D2).
export const startRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/start',
  validateSearch,
  component: lazyRouteComponent(loadView, 'StartPage'),
})

if (typeof window !== 'undefined') {
  const preload = () => {
    void loadView().catch(() => undefined)
    void preloadToastViewport().catch(() => undefined)
  }
  window.addEventListener(
    'load',
    () => {
      // Safari before 18.4 has no requestIdleCallback.
      const idle = (window as { requestIdleCallback?: (cb: () => void) => number })
        .requestIdleCallback
      if (idle) idle.call(window, preload)
      else window.setTimeout(preload, 1500)
    },
    { once: true },
  )
}
