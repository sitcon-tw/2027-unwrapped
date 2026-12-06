import '../styles/theme.css'

import variableFontCss from '@fontsource-variable/noto-sans-tc/index.css?url'

import { RouterProvider } from '@tanstack/react-router'
import { startTransition, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { dropHomeShell } from '../routes/index/shell-handoff'
import { AppProviders } from './providers'
import { router } from './router'
import { startApp } from './startup'

// The variable face's 108 @font-face rules (45 kB gzip) are not render-blocking (P3): index.html
// inlines the one rule the home wordmark needs (vite.config.ts) and the rest load from here, as a
// plain stylesheet (a dynamic import() would add a script before the page's load event). Glyphs
// only download when text needs them; until then text is drawn in a fallback face, as before
// (font-display: swap).
const fonts = document.createElement('link')
fonts.rel = 'stylesheet'
fonts.href = variableFontCss
document.head.append(fonts)

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Missing #root element')

// Own stacking context so portals and the WebGL background layer predictably.
rootElement.classList.add('isolate')

// index.html carries the home page pre-rendered (routes/index/shell.tsx); on any other route it
// is hidden from the start, and goes now. On home, the page hands over from it.
if (document.documentElement.hasAttribute('data-no-shell')) dropHomeShell()

startApp(router)

// The first page renders as a transition, which React renders in slices of a few ms instead of
// one long task (P3: after the pre-rendered home has painted, it counts as blocking time). The
// route resolves first: resolving it during the render would update the router's store and
// re-render everything synchronously.
const root = createRoot(rootElement)
const render = () =>
  startTransition(() =>
    root.render(
      <StrictMode>
        <AppProviders>
          <RouterProvider router={router} />
        </AppProviders>
      </StrictMode>,
    ),
  )
router.load().then(render, render)
