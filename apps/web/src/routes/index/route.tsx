import { createRoute, Link, useNavigate } from '@tanstack/react-router'
import { flowCopy } from '@unwrapped/content/copy/flow'
import { useMemo } from 'react'

import { rootRoute } from '@/app/root-route'
import { homeScene } from '@/flow/scenes'
import { setNoAgent } from '@/flow/state'
import { Enter, FlowFrame, useFlowScene, usePageExit } from '@/flow/ui'
import { Button } from '@/ui'

/** F1 首頁 (storyboard §F1): the wordmark, one way in, two side doors and the privacy promise. */
function HomePage() {
  const navigate = useNavigate()
  const scene = useMemo(() => homeScene(), [])
  useFlowScene(scene)
  const { visible, leave, Presence } = usePageExit()

  const start = (noAgent: boolean) =>
    leave(() => {
      setNoAgent(noAgent)
      void navigate({ to: '/start', search: noAgent ? { mode: 'no-agent' } : {} })
    })

  return (
    <FlowFrame route="index">
      <Presence>
        {visible && (
          <div key="home" className="flex flex-1 flex-col">
            <Enter at={0} className="mt-4">
              <p className="text-sm font-bold tracking-wide text-cream-muted">
                {flowCopy.homeKicker.text}
              </p>
            </Enter>
            <Enter at={120} hero className="mt-6">
              <h1 className="text-6xl font-black tracking-tight text-cream">
                {flowCopy.homeTitle.text}
              </h1>
            </Enter>
            <Enter at={360} className="mt-3">
              <p className="text-lg text-cream-muted">{flowCopy.homeSubtitle.text}</p>
            </Enter>

            <div className="flex-1" />

            <Enter at={640}>
              <p className="mb-2 text-center text-sm text-cream-muted">
                {flowCopy.homeDuration.text}
              </p>
            </Enter>
            <Enter at={600} className="grid">
              <Button variant="primary" size="lg" onClick={() => start(false)}>
                {flowCopy.homeStart.text}
              </Button>
            </Enter>
            <Enter at={720} className="mt-3 flex justify-center gap-2">
              <Button variant="ghost" onClick={() => start(true)}>
                {flowCopy.homeNoAgent.text}
              </Button>
              <Button variant="ghost" onClick={() => leave(() => void navigate({ to: '/quiz' }))}>
                {flowCopy.homeQuizOnly.text}
              </Button>
            </Enter>
            <Enter at={800} className="mt-6 text-center">
              <Link
                to="/privacy"
                className="inline-flex min-h-11 items-center text-xs text-cream-muted underline underline-offset-4 focus-ring"
              >
                {flowCopy.homePrivacy.text}
              </Link>
            </Enter>
          </div>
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
