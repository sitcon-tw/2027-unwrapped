import { createRoute } from '@tanstack/react-router'

import { rootRoute } from '@/app/root-route'

function Placeholder() {
  return <main data-route="privacy" />
}

export const privacyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/privacy',
  component: Placeholder,
})
