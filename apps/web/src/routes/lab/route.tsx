import { createRoute } from '@tanstack/react-router'

import { rootRoute } from '@/app/root-route'

import { LabPage } from './lab-page'

// Registered only in dev builds (see app/router.tsx). Not a product page:
// a review board for tokens and components.
export const labRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/lab',
  component: LabPage,
})
