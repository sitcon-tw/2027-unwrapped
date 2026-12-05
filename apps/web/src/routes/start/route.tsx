import { createRoute, useNavigate } from '@tanstack/react-router'
import { AnimatePresence, m } from 'motion/react'
import { useEffect } from 'react'

import { rootRoute } from '@/app/root-route'
import { useStore } from '@/data/store'
import { enterFlow } from '@/flow/agents'
import { DataStep } from '@/flow/data-step'
import { GithubStep } from '@/flow/github-step'
import { PasteStep } from '@/flow/paste-step'
import { PromptStep } from '@/flow/prompt-step'
import { ensureNonce, setNoAgent } from '@/flow/state'
import { FlowFrame } from '@/flow/ui'

export const START_STEPS = ['github', 'prompt', 'paste', 'data'] as const
export type StartStep = (typeof START_STEPS)[number]

export interface StartSearch {
  step?: StartStep
  mode?: 'no-agent'
}

function validateSearch(raw: Record<string, unknown>): StartSearch {
  const out: StartSearch = {}
  if (typeof raw.step === 'string' && (START_STEPS as readonly string[]).includes(raw.step)) {
    out.step = raw.step as StartStep
  }
  if (raw.mode === 'no-agent') out.mode = 'no-agent'
  return out
}

/** F2–F5 in one route, so the steps hand over inside one AnimatePresence. */
function StartPage() {
  const search: StartSearch = startRoute.useSearch()
  const navigate = useNavigate()
  const hasPayload = useStore((s) => s.payload.payload !== null)

  const noAgent = search.mode === 'no-agent'
  useEffect(() => {
    setNoAgent(noAgent)
    // 「我沒有 agent」 preselects the terminal on F3; the normal entry keeps the session's pick.
    enterFlow(noAgent)
  }, [noAgent])

  let step: StartStep = search.step ?? 'github'
  // The data view needs a decoded string; without one, the paste step.
  if (step === 'data' && !hasPayload) step = 'paste'

  const go = (next: StartStep) =>
    void navigate({
      to: '/start',
      search: { ...(noAgent ? { mode: 'no-agent' } : {}), step: next },
    })

  return (
    <FlowFrame route="start">
      <AnimatePresence mode="popLayout">
        <m.div key={step} className="flex flex-1 flex-col" data-step={step}>
          {step === 'github' && (
            <GithubStep
              onNext={() => {
                ensureNonce()
                go('prompt')
              }}
            />
          )}
          {step === 'prompt' && (
            <PromptStep onBack={() => go('github')} onDone={() => go('paste')} />
          )}
          {step === 'paste' && (
            <PasteStep onDecoded={() => go('data')} onBack={() => go('prompt')} />
          )}
          {step === 'data' && <DataStep />}
        </m.div>
      </AnimatePresence>
    </FlowFrame>
  )
}

export const startRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/start',
  validateSearch,
  component: StartPage,
})
