import '@fontsource-variable/noto-sans-tc'
import '../styles/theme.css'

import { RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { AppProviders } from './providers'
import { router } from './router'
import { startApp } from './startup'

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Missing #root element')

// Own stacking context so portals and the WebGL background layer predictably.
rootElement.classList.add('isolate')

startApp(router)

createRoot(rootElement).render(
  <StrictMode>
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>
  </StrictMode>,
)
