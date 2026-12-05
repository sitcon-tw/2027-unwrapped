import { createRoute } from '@tanstack/react-router'

import { rootRoute } from '@/app/root-route'

import { GroupsPage } from './groups-page'

export const groupsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/groups',
  component: GroupsPage,
})
