import { createRoute } from '@tanstack/react-router'

import { rootRoute } from '@/app/root-route'

function Placeholder() {
  return <main data-route="wall" />
}

export const wallRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/wall',
  component: Placeholder,
})
