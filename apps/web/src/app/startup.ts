import type { AnyRouter, RouterHistory } from '@tanstack/react-router'

import { appPath, gtmLoaded, isGtmRoute, loadGtm, track, trackLanding } from '../analytics'
import { initBackend, whenBackendReady, whenDeployConfigLoaded } from '../api/backend'
import { applyReferrerPolicy } from '../auth/scrub'

export interface StartOptions {
  /** Full page load of `href`; replaced in tests (jsdom cannot navigate). */
  hardNavigate?: (href: string) => void
}

type StartRouter = Pick<AnyRouter, 'subscribe'> & { history: RouterHistory }
type ResolvedLocation = { pathname: string }

interface GtmMode {
  onResolved(to: ResolvedLocation): void
  dispose(): void
}

/**
 * Opt-in GTM mode, only when config.json sets `gtmId`. Loads GTM on / or /privacy and counts
 * page_view there. Its cost: GTM cannot be removed from a document, so once it is loaded,
 * every navigation to another route becomes a full page load (router history is patched to
 * reload instead of pushState, and back/forward reloads at once). That breaks the smooth
 * landing -> start transition, which is why the default config has no gtmId.
 */
function enableGtmMode(
  router: StartRouter,
  gtmId: string,
  hardNavigate: (href: string) => void,
): GtmMode {
  let lastCounted: string | null = null
  const countPageView = () => {
    const path = appPath(globalThis.location.pathname)
    if (!isGtmRoute() || path === lastCounted) return
    if (loadGtm(gtmId) && track({ name: 'page_view' })) lastCounted = path
  }

  const history = router.history
  const { push, replace } = history
  const guard =
    (original: RouterHistory['push']): RouterHistory['push'] =>
    (path: string, state?: unknown, navigateOpts?: Parameters<RouterHistory['push']>[2]) => {
      const target = new URL(path, globalThis.location.href)
      if (gtmLoaded() && !isGtmRoute(target.pathname)) {
        hardNavigate(target.href)
        return
      }
      original.call(history, path, state, navigateOpts)
    }
  history.push = guard(push)
  history.replace = guard(replace)

  // Back/forward changes the URL before anyone can intercept it: reload as soon as it does.
  const onPopstate = () => {
    if (gtmLoaded() && !isGtmRoute()) hardNavigate(globalThis.location.href)
  }
  globalThis.addEventListener('popstate', onPopstate)

  countPageView()
  return {
    onResolved(to) {
      // Fallback for any other way the URL reached a non-GTM route with GTM loaded.
      if (gtmLoaded() && !isGtmRoute()) {
        hardNavigate(globalThis.location.href)
        return
      }
      if (isGtmRoute(to.pathname)) countPageView()
      else lastCounted = null
    },
    dispose() {
      globalThis.removeEventListener('popstate', onPopstate)
      history.push = push
      history.replace = replace
    },
  }
}

/**
 * Startup side effects, run once before the first render:
 * - set the referrer policy for the current route, pick the backend and call /v1/meta;
 * - on the first resolution of `/`, send `landing` once with the arriving URL's utm_content
 *   (read here, before anything scrubs the URL);
 * - only if config.json sets gtmId: the opt-in GTM mode above. Without it, no GTM code runs
 *   and router history is left alone.
 * Nothing is restored from storage (PLAN-impl §2.5). The /auth/github callback is handled by
 * its own route (completeGitHubLogin), not here. Returns a function that undoes all of it.
 */
export function startApp(router: StartRouter, options: StartOptions = {}): () => void {
  const hardNavigate = options.hardNavigate ?? ((href: string) => globalThis.location.assign(href))
  const arrivingSearch = globalThis.location.search
  applyReferrerPolicy()
  void initBackend()

  let disposed = false
  let gtm: GtmMode | null = null
  void whenDeployConfigLoaded().then((config) => {
    const gtmId = config?.gtmId ?? null
    if (disposed || !gtmId) return
    gtm = enableGtmMode(router, gtmId, hardNavigate)
  })

  let landingQueued = false
  const unsubscribe = router.subscribe('onResolved', ({ toLocation }) => {
    applyReferrerPolicy(globalThis.location.pathname)
    if (!landingQueued && appPath(toLocation.pathname) === '/') {
      landingQueued = true
      void whenBackendReady().then(() => trackLanding(arrivingSearch))
    }
    gtm?.onResolved(toLocation)
  })

  return () => {
    disposed = true
    unsubscribe()
    gtm?.dispose()
  }
}
