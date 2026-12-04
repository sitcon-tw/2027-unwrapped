import { createRoute } from '@tanstack/react-router'

import { rootRoute } from '@/app/root-route'

// No ViewModel store exists yet (B8 wires payload → ViewModel and renders
// <StoryPage> from ./story-page with it). Until then /story is an empty shell.
function StoryRoute() {
  return <main data-route="story" />
}

export const storyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/story',
  component: StoryRoute,
})
