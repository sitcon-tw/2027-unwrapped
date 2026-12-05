import { createRoute } from '@tanstack/react-router'

import { rootRoute } from '@/app/root-route'

import { MePage } from './me-page'

export const meRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/me',
  component: MePage,
})
