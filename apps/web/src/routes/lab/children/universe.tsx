import { createRoute, lazyRouteComponent } from '@tanstack/react-router'

import { labRoute } from '../lab-root'

/** /lab/universe: the WebGL2 halftone universe (B1), presets A/B/C and live parameters. */
export const route = createRoute({
  getParentRoute: () => labRoute,
  path: '/universe',
  // __LAB__ inline so production builds drop the chunk.
  component: __LAB__
    ? lazyRouteComponent(() => import('@/universe/lab/universe-lab'), 'UniverseLab')
    : () => null,
})
