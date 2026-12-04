import type { AnyRouter, RouterHistory } from '@tanstack/react-router'

import { gtmLoaded, isGtmRoute, loadGtm, track } from '../analytics'
import { initBackend, whenDeployConfigLoaded } from '../api/backend'
import { applyReferrerPolicy } from '../auth/scrub'

export interface StartOptions {
  /** Full page load of `href`; replaced in tests (jsdom cannot navigate). */
  hardNavigate?: (href: string) => void
}

type StartRouter = Pick<AnyRouter, 'subscribe'> & { history: RouterHistory }

/**
 * Startup side effects, run once before the first render:
 * - set the referrer policy for the current route, pick the backend and call /v1/meta;
 * - load GTM once config.json is known, only on / and /privacy (see analytics);
 * - after GTM is in the document, any navigation to another route becomes a full page load,
 *   so story, cards, me, groups, wall, quiz, start and auth always run without GTM;
 * - count a page_view after each resolved navigation to / or /privacy.
 * Nothing is restored from storage (PLAN-impl §2.5). The /auth/github callback is handled by
 * its own route (completeGitHubLogin), not here. Returns a function that undoes all of it.
 */
export function startApp(router: StartRouter, options: StartOptions = {}): () => void {
  const hardNavigate = options.hardNavigate ?? ((href: string) => globalThis.location.assign(href))
  applyReferrerPolicy()
  void initBackend()
  let gtmId: string | null = null
  void whenDeployConfigLoaded().then((config) => {
    gtmId = config?.gtmId ?? null
    loadGtm(gtmId)
  })

  // Leaving a GTM page for any other route: reload instead of pushState, so GTM's history
  // listener never sees the new route and the new document starts without GTM.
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

  const unsubscribe = router.subscribe('onResolved', ({ toLocation, pathChanged }) => {
    applyReferrerPolicy(globalThis.location.pathname)
    // Fallback for any other way the URL reached a non-GTM route with GTM loaded.
    if (gtmLoaded() && !isGtmRoute()) {
      hardNavigate(globalThis.location.href)
      return
    }
    // A navigation that was turned into a full page load resolves the old path again.
    if (!pathChanged || !isGtmRoute(toLocation.pathname) || !isGtmRoute()) return
    loadGtm(gtmId)
    track({ name: 'page_view' })
  })

  return () => {
    unsubscribe()
    globalThis.removeEventListener('popstate', onPopstate)
    history.push = push
    history.replace = replace
  }
}
