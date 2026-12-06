import { createRootRoute, Outlet } from '@tanstack/react-router'

import { SiteMusic } from '@/audio/music-toggle'
import { UniverseHost } from '@/universe/host'

/** The universe canvas and the music live here, once, so no route change ever restarts them. */
function RootLayout() {
  return (
    <>
      <UniverseHost />
      <Outlet />
      <SiteMusic />
    </>
  )
}

export const rootRoute = createRootRoute({
  component: RootLayout,
})
