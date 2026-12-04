import { createRoute } from '@tanstack/react-router'

import { rootRoute } from '@/app/root-route'

function Placeholder() {
  return <main data-route="cards" />
}

export const cardsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/cards',
  component: Placeholder,
})
