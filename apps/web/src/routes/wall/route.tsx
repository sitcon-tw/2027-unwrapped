import { createRoute } from '@tanstack/react-router'

import { rootRoute } from '@/app/root-route'

import { WallPage } from './wall-page'

export const wallRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/wall',
  component: WallPage,
})
