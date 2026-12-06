import { createRoute, lazyRouteComponent } from '@tanstack/react-router'

import { rootRoute } from '@/app/root-route'

/** O6: staff moderation of the question wall. */
export const adminRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/admin/questions',
  component: lazyRouteComponent(() => import('./admin-page'), 'AdminPage'),
})
