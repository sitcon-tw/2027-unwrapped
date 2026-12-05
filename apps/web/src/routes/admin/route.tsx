import { createRoute } from '@tanstack/react-router'

import { rootRoute } from '@/app/root-route'

import { AdminPage } from './admin-page'

/** O6: staff moderation of the question wall. */
export const adminRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/admin/questions',
  component: AdminPage,
})
