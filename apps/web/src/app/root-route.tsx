import { createRootRoute, Outlet } from '@tanstack/react-router'

import { UniverseHost } from '@/universe/host'

/** The universe canvas lives here, once, so no route change ever remounts it. */
function RootLayout() {
  return (
    <>
      <UniverseHost />
      <Outlet />
    </>
  )
}

export const rootRoute = createRootRoute({
  component: RootLayout,
})
