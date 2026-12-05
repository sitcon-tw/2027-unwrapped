import { useNavigate } from '@tanstack/react-router'
import { AnimatePresence, m } from 'motion/react'
import { useEffect } from 'react'

import { useStore } from '@/data/store'
import { enterFlow } from '@/flow/agents'
import { DataStep } from '@/flow/data-step'
import { GithubStep } from '@/flow/github-step'
import { PasteStep } from '@/flow/paste-step'
import { PromptStep } from '@/flow/prompt-step'
import { ensureNonce, setNoAgent } from '@/flow/state'
import { FlowFrame } from '@/flow/ui'

import { startRoute, type StartSearch, type StartStep } from './route'

/** F2–F5 in one route, so the steps hand over inside one AnimatePresence. */
export function StartPage() {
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

  // F5 shows the decoded data: fetch the stories' chunk now so F5 -> P0 never waits (D2).
  useEffect(() => {
    if (step === 'data') void import('../story/view').catch(() => undefined)
  }, [step])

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
