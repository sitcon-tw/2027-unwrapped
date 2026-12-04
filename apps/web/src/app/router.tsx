import { createRouter } from '@tanstack/react-router'

import { adminRoute } from '../routes/admin/route'
import { authRoute } from '../routes/auth/route'
import { cardsRoute } from '../routes/cards/route'
import { groupsRoute } from '../routes/groups/route'
import { indexRoute } from '../routes/index/route'
import { LAB_ENABLED, labRouteTree } from '../routes/lab/route'
import { meRoute } from '../routes/me/route'
import { privacyRoute } from '../routes/privacy/route'
import { quizRoute } from '../routes/quiz/route'
import { settingsRoute } from '../routes/settings/route'
import { startRoute } from '../routes/start/route'
import { storyRoute } from '../routes/story/route'
import { wallRoute } from '../routes/wall/route'
import { rootRoute } from './root-route'

// Composition only: each feature owns its own folder under src/routes/.
const routeTree = rootRoute.addChildren([
  indexRoute,
  startRoute,
  authRoute,
  settingsRoute,
  storyRoute,
  quizRoute,
  cardsRoute,
  meRoute,
  wallRoute,
  adminRoute,
  groupsRoute,
  privacyRoute,
  ...(LAB_ENABLED ? [labRouteTree] : []),
])

export const router = createRouter({
  routeTree,
  basepath: import.meta.env.BASE_URL,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
