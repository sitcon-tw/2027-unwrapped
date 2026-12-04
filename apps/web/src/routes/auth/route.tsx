import { createRoute } from '@tanstack/react-router'

import { rootRoute } from '@/app/root-route'

function Placeholder() {
  return <main data-route="auth" />
}

export const authRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/auth/github',
  component: Placeholder,
})
