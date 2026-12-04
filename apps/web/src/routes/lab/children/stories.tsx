import { createRoute, lazyRouteComponent } from '@tanstack/react-router'

import { labRoute } from '../lab-root'

// /lab/stories: the StoryPlayer demo (B2). Collected by routes/lab/route.tsx.
export const route = createRoute({
  getParentRoute: () => labRoute,
  path: 'stories',
  component: __LAB__
    ? lazyRouteComponent(() => import('@/stories/engine/demo/stories-lab'), 'StoriesLab')
    : () => null,
})
