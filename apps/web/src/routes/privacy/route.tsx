import { createRoute } from '@tanstack/react-router'

import { rootRoute } from '@/app/root-route'

import { PrivacyPage } from './privacy-page'

export const privacyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/privacy',
  component: PrivacyPage,
})
