import { createRoute } from '@tanstack/react-router'

import { rootRoute } from '@/app/root-route'

function Placeholder() {
  return <main data-route="start" />
}

export const startRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/start',
  component: Placeholder,
})
