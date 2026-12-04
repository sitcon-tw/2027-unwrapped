import { createRoute, lazyRouteComponent, type AnyRoute } from '@tanstack/react-router'

import { labRoute } from './lab-root'

export { LAB_ENABLED, labRoute } from './lab-root'

const labIndexRoute = createRoute({
  getParentRoute: () => labRoute,
  path: '/',
  // __LAB__ inline (not LAB_ENABLED) so the bundler drops the chunk in production.
  component: __LAB__ ? lazyRouteComponent(() => import('./lab-page'), 'LabPage') : () => null,
})

// Every routes/lab/children/*.tsx exports `route`; collected here so parallel
// work never shares an edit point.
// Each child must guard its lazy component with __LAB__ the same way.
const childModules = import.meta.glob<{ route: AnyRoute }>('./children/*.tsx', { eager: true })
const childRoutes = Object.keys(childModules)
  .sort()
  .map((key) => childModules[key]!.route)

export const labRouteTree = labRoute.addChildren([labIndexRoute, ...childRoutes])
