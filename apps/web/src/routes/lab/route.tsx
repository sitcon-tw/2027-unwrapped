import { createRoute } from '@tanstack/react-router'

import { rootRoute } from '@/app/root-route'

// Registered only in dev builds (see app/router.tsx).
function Placeholder() {
  return <main data-route="lab" />
}

export const labRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/lab',
  component: Placeholder,
})
