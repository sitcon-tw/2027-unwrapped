import { createRoute } from '@tanstack/react-router'

import { rootRoute } from '@/app/root-route'

function Placeholder() {
  return <main data-route="story" />
}

export const storyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/story',
  component: Placeholder,
})
