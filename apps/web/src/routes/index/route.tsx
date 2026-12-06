import { createRoute, Link, useNavigate } from '@tanstack/react-router'
import { flowCopy } from '@unwrapped/content/copy/flow'
import { useMemo } from 'react'

import { rootRoute } from '@/app/root-route'
import { FlowSteps } from '@/flow/flow-steps'
import { homeScene } from '@/flow/scenes'
import { Enter, FlowFrame, useFlowScene, usePageExit } from '@/flow/ui'
import { Button } from '@/ui'

import { Wordmark } from './wordmark'

/** F1 首頁 (storyboard §F1): the wordmark, one way in, two side doors and the privacy promise. */
function HomePage() {
  const navigate = useNavigate()
  const scene = useMemo(() => homeScene(), [])
  useFlowScene(scene)
  const { visible, leave, Presence } = usePageExit()

  const start = (noAgent: boolean) =>
    // /start applies the mode from the URL; importing the flow state here would put the prompt
    // builder and the lookup client in the home page's bundle (D2: home JS budget).
    leave(() => void navigate({ to: '/start', search: noAgent ? { mode: 'no-agent' } : {} }))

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
              <Wordmark>{flowCopy.homeTitle.text}</Wordmark>
            </Enter>
            <Enter at={360} className="mt-3">
              <p className="text-lg text-cream-muted">{flowCopy.homeSubtitle.text}</p>
            </Enter>

            <div className="flex-1" />

            <Enter at={640}>
              <p className="mb-2 text-sm text-cream-muted">{flowCopy.homeDuration.text}</p>
            </Enter>
            <Enter at={600} className="grid">
              <Button variant="accent" size="lg" onClick={() => start(false)}>
                {flowCopy.homeStart.text}
              </Button>
            </Enter>
            {/* One column (V1-2 follow-up): everything starts at the column's left edge, like the
                kicker and wordmark. The ghost buttons have a visible surface (U1a), so their edge,
                not their text, lines up with it. */}
            <Enter at={720} className="mt-3 flex flex-wrap gap-2">
              <Button variant="ghost" onClick={() => start(true)}>
                {flowCopy.homeNoAgent.text}
              </Button>
              <Button variant="ghost" onClick={() => leave(() => void navigate({ to: '/quiz' }))}>
                {flowCopy.homeQuizOnly.text}
              </Button>
            </Enter>
            {/* The deal in three steps, before anyone has to ask (U1b, storyboard §F1). */}
            <Enter at={760} className="mt-6">
              <FlowSteps variant="home" />
            </Enter>
            <Enter at={800} className="mt-4">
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
