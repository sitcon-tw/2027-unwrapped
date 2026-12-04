import { createRoute } from '@tanstack/react-router'

import { rootRoute } from '@/app/root-route'

function Placeholder() {
  return <main data-route="index" />
}

export const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: Placeholder,
})
