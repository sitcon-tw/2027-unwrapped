import { createRoute, useNavigate } from '@tanstack/react-router'
import { flowCopy } from '@unwrapped/content/copy/flow'
import { lazy, Suspense, useMemo, useState } from 'react'

import { rootRoute } from '@/app/root-route'
import { homeScene } from '@/flow/scenes'
import { Enter, FlowFrame, useFlowScene, usePageExit } from '@/flow/ui'

import type { HomeSheet } from './home-sheets'
import { HOME_LINK_CLASS, HomeView } from './home-view'
import { useShellHandoff } from './shell-handoff'

// Loaded on first open, outside the home page's initial JS (D2).
const loadSheets = () => import('./home-sheets')
const HomeSheets = lazy(() => loadSheets().then((m) => ({ default: m.HomeSheets })))

/** F1 首頁 (storyboard §F1). The view is home-view.tsx; index.html carries it pre-rendered. */
function HomePage() {
  const navigate = useNavigate()
  const scene = useMemo(() => homeScene(), [])
  useFlowScene(scene)
  const { visible, leave, Presence } = usePageExit()
  // Under the pre-rendered shell until both are still (shell-handoff.ts).
  const shell = useShellHandoff()

  // The open overlay (privacy or the music's credit); `sheetsUsed` keeps them mounted after the
  // first open, so closing animates out.
  const [sheet, setSheet] = useState<HomeSheet | null>(null)
  const [sheetsUsed, setSheetsUsed] = useState(false)
  const openSheet = (name: HomeSheet) => {
    shell.handOver()
    setSheetsUsed(true)
    setSheet(name)
  }

  const go = (then: () => void) => {
    shell.handOver()
    leave(then)
  }
  const start = () => go(() => void navigate({ to: '/start' }))

  return (
    <FlowFrame route="index" className={shell.waiting ? 'opacity-0' : undefined}>
      <Presence>
        {visible && (
          <HomeView
            key="home"
            Enter={Enter}
            onStart={start}
            links={
              <>
                <button
                  type="button"
                  className={HOME_LINK_CLASS}
                  onPointerEnter={() => void loadSheets()}
                  onClick={() => openSheet('privacy')}
                >
                  {flowCopy.homePrivacy.text}
                </button>
                <button
                  type="button"
                  className={HOME_LINK_CLASS}
                  onPointerEnter={() => void loadSheets()}
                  onClick={() => openSheet('music')}
                >
                  {flowCopy.homeMusicCredit.text}
                </button>
              </>
            }
          />
        )}
      </Presence>
      {sheetsUsed && (
        <Suspense fallback={null}>
          <HomeSheets open={sheet} onClose={() => setSheet(null)} />
        </Suspense>
      )}
    </FlowFrame>
  )
}

export const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: HomePage,
})
