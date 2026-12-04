import type { AnyRouter } from '@tanstack/react-router'

import { isSensitiveRoute, loadGtm, track } from '../analytics'
import { initBackend, whenDeployConfigLoaded } from '../api/backend'
import { hydrateTwin } from '../api/twins'
import { hydrateUploads } from '../data/uploads'

/**
 * Startup side effects, run once before the first render:
 * - restore this tab's uploads and twin, pick the backend and call /v1/meta;
 * - load GTM once config.json is known (never on /auth, /settings, /me);
 * - count a page_view after each resolved navigation, except on those routes.
 * The /auth/github callback is handled by its own route (completeGitHubLogin), not here.
 * Returns the router unsubscribe function.
 */
export function startApp(router: Pick<AnyRouter, 'subscribe'>): () => void {
  hydrateUploads()
  hydrateTwin()
  void initBackend()
  let gtmId: string | null = null
  void whenDeployConfigLoaded().then((config) => {
    gtmId = config?.gtmId ?? null
    loadGtm(gtmId)
  })
  return router.subscribe('onResolved', ({ toLocation }) => {
    if (isSensitiveRoute(toLocation.pathname) || isSensitiveRoute()) return
    // Landing on a sensitive route skipped GTM; load it on the first allowed page.
    loadGtm(gtmId)
    track({ name: 'page_view' })
  })
}
