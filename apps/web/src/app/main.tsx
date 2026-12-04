import '@fontsource-variable/noto-sans-tc'
import '../styles/theme.css'

import { RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { router } from './router'

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Missing #root element')

// Own stacking context so portals and the WebGL background layer predictably.
rootElement.classList.add('isolate')

createRoot(rootElement).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
