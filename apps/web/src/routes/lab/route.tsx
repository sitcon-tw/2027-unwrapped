import { createRoute, lazyRouteComponent } from '@tanstack/react-router'

import { rootRoute } from '@/app/root-route'

// Registered only in dev builds (see app/router.tsx). Not a product page:
// a review board for tokens and components. The page itself is a dev-only
// lazy chunk, so production builds drop it entirely.
export const labRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/lab',
  component: import.meta.env.DEV
    ? lazyRouteComponent(() => import('./lab-page'), 'LabPage')
    : () => null,
})
