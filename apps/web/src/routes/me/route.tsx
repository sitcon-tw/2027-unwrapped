import { createRoute } from '@tanstack/react-router'

import { rootRoute } from '@/app/root-route'

function Placeholder() {
  return <main data-route="me" />
}

export const meRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/me',
  component: Placeholder,
})
