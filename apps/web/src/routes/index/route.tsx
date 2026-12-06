import { createRoute, Link, useNavigate } from '@tanstack/react-router'
import { flowCopy } from '@unwrapped/content/copy/flow'
import { useMemo } from 'react'

import { rootRoute } from '@/app/root-route'
import { homeScene } from '@/flow/scenes'
import { Enter, FlowFrame, useFlowScene, usePageExit } from '@/flow/ui'

import { HomeView, PRIVACY_LINK_CLASS } from './home-view'
import { useShellHandoff } from './shell-handoff'

/** F1 首頁 (storyboard §F1). The view is home-view.tsx; index.html carries it pre-rendered. */
function HomePage() {
  const navigate = useNavigate()
  const scene = useMemo(() => homeScene(), [])
  useFlowScene(scene)
  const { visible, leave, Presence } = usePageExit()
  // Under the pre-rendered shell until both are still (shell-handoff.ts).
  const shell = useShellHandoff()

  const go = (then: () => void) => {
    shell.handOver()
    leave(then)
  }
  const start = (noAgent: boolean) =>
    // /start applies the mode from the URL; importing the flow state here would put the prompt
    // builder and the lookup client in the home page's bundle (D2: home JS budget).
    go(() => void navigate({ to: '/start', search: noAgent ? { mode: 'no-agent' } : {} }))

  return (
    <FlowFrame route="index" className={shell.waiting ? 'opacity-0' : undefined}>
      <Presence>
        {visible && (
          <HomeView
            key="home"
            Enter={Enter}
            onStart={() => start(false)}
            onNoAgent={() => start(true)}
            onQuiz={() => go(() => void navigate({ to: '/quiz' }))}
            privacy={
              <Link to="/privacy" className={PRIVACY_LINK_CLASS} onClick={shell.handOver}>
                {flowCopy.homePrivacy.text}
              </Link>
            }
          />
        )}
      </Presence>
    </FlowFrame>
  )
}

export const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: HomePage,
})
