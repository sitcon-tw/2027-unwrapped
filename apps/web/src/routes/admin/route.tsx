import { createRoute } from '@tanstack/react-router'

import { rootRoute } from '@/app/root-route'

function Placeholder() {
  return <main data-route="admin" />
}

export const adminRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/admin',
  component: Placeholder,
})
