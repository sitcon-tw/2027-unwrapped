import { createRoute, lazyRouteComponent } from '@tanstack/react-router'

import { labRoute } from '../lab-root'

/** /lab/cards: the share-card compositor (B7) with its demo templates. */
export const route = createRoute({
  getParentRoute: () => labRoute,
  path: '/cards',
  // __LAB__ inline so production builds drop the chunk.
  component: __LAB__
    ? lazyRouteComponent(() => import('@/cards/compositor/lab/cards-lab'), 'CardsLab')
    : () => null,
})
