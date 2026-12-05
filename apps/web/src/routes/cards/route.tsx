import { createRoute, lazyRouteComponent } from '@tanstack/react-router'

import { rootRoute } from '@/app/root-route'

// The page is its own chunk: only the route object ships with the home page (D2 budget).
export const cardsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/cards',
  component: lazyRouteComponent(() => import('./view'), 'CardsRoute'),
})

export { cardsNavigation, CARD_MORPH_NAME, supportsMorph } from './morph'
