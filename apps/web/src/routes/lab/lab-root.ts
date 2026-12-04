import { createRoute, Outlet } from '@tanstack/react-router'

import { rootRoute } from '@/app/root-route'

/**
 * The design lab: a review board for tokens, components and engines. Not a
 * product page. Registered only when {@link LAB_ENABLED} (see app/router.tsx).
 *
 * Adding a lab page: drop a file in routes/lab/children/ that exports `route`,
 * created with `getParentRoute: () => labRoute` and a lazy component. It is
 * picked up automatically; do not edit app/router.tsx or this file.
 */
export const LAB_ENABLED = __LAB__

export const labRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/lab',
  component: Outlet,
})
