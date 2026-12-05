import { createRoute, lazyRouteComponent } from '@tanstack/react-router'

import { rootRoute } from '@/app/root-route'

// The page is its own chunk: only the route object ships with the home page (D2 budget).
export const quizRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/quiz',
  component: lazyRouteComponent(() => import('./view'), 'QuizFlow'),
})
