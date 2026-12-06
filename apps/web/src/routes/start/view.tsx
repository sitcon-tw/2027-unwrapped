import { useNavigate } from '@tanstack/react-router'
import { AnimatePresence, m } from 'motion/react'
import { useEffect } from 'react'

import { updateSlice, useStore } from '@/data/store'
import { enterFlow } from '@/flow/agents'
import { DataStep } from '@/flow/data-step'
import { FlowSteps } from '@/flow/flow-steps'
import { GithubStep } from '@/flow/github-step'
import { PasteStep } from '@/flow/paste-step'
import { PromptStep } from '@/flow/prompt-step'
import { ensureNonce, setNoAgent } from '@/flow/state'
import { Enter, FlowFrame } from '@/flow/ui'

import { startRoute, type StartSearch, type StartStep } from './route'

const STEP_NUMBER: Partial<Record<StartStep, 1 | 2 | 3>> = { github: 1, prompt: 2, paste: 3 }

/** F2–F5 in one route, so the steps hand over inside one AnimatePresence. */
export function StartPage() {
  const search: StartSearch = startRoute.useSearch()
  const navigate = useNavigate()
  const hasPayload = useStore((s) => s.payload.payload !== null)

  const noAgent = search.mode === 'no-agent'
  useEffect(() => {
    setNoAgent(noAgent)
    // ?mode=no-agent (a direct link; home no longer has the button) preselects the terminal on
    // F3; the normal entry keeps the session's pick.
    enterFlow(noAgent)
  }, [noAgent])

  let step: StartStep = search.step ?? 'github'
  // The data view needs a decoded string; without one, the paste step.
  if (step === 'data' && !hasPayload) step = 'paste'

  // F5 shows the decoded data: fetch the stories' chunk now so F5 -> P0 never waits (D2).
  useEffect(() => {
    if (step === 'data') void import('../story/view').catch(() => undefined)
  }, [step])

  const go = (next: StartStep) =>
    void navigate({
      to: '/start',
      search: { ...(noAgent ? { mode: 'no-agent' } : {}), step: next },
    })

  // The indicator stays mounted across F2–F4, outside the steps' hand-over, so it advances in
  // place (the line fills, the next ring lights) instead of leaving and re-entering with each page.
  const current = STEP_NUMBER[step]

  return (
    <FlowFrame route="start">
      <AnimatePresence mode="popLayout">
        {current !== undefined && (
          <Enter key="flow-steps" at={0} className="mt-2">
            <FlowSteps variant="compact" current={current} />
          </Enter>
        )}
      </AnimatePresence>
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
            <PromptStep
              onBack={() => go('github')}
              onDone={() => go('paste')}
              onSkip={() => {
                // No payload: the stories play from the GitHub snapshot alone (story view).
                updateSlice('payload', { githubOnly: true })
                void navigate({ to: '/story' })
              }}
            />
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
