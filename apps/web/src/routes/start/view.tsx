import { useNavigate } from '@tanstack/react-router'
import { AnimatePresence, m } from 'motion/react'
import { useEffect } from 'react'

import { useStore } from '@/data/store'
import { DataStep } from '@/flow/data-step'
import { hasLocalModules } from '@/flow/prompt'
import { ModulesStep } from '@/flow/modules-step'
import { PasteStep } from '@/flow/paste-step'
import { PromptStep } from '@/flow/prompt-step'
import {
  ensureNonce,
  flowStore,
  parseSelectionParam,
  restoreModules,
  setNoAgent,
  useFlow,
} from '@/flow/state'
import { FlowFrame } from '@/flow/ui'

import { startRoute, type StartSearch, type StartStep } from './route'

/** F2–F5 in one route, so the steps hand over inside one AnimatePresence. */
export function StartPage() {
  const search: StartSearch = startRoute.useSearch()
  const navigate = useNavigate()
  const hasPayload = useStore((s) => s.payload.payload !== null)
  const modules = useFlow((s) => s.modules)

  const noAgent = search.mode === 'no-agent'
  useEffect(() => {
    setNoAgent(noAgent)
  }, [noAgent])

  // Back from GitHub: restore the switches, then drop them from the URL.
  useEffect(() => {
    if (search.modules === undefined) return
    const restored = parseSelectionParam(search.modules, flowStore.getState().modules)
    if (restored) restoreModules(restored)
    void navigate({
      to: '/start',
      search: { ...(search.mode ? { mode: search.mode } : {}), step: search.step },
      replace: true,
    })
  }, [search.modules, search.mode, search.step, navigate])

  let step: StartStep = search.step ?? 'modules'
  // Steps that cannot show anything fall back to the one that can.
  if (step === 'data' && !hasPayload) step = 'paste'
  if (step === 'prompt' && !hasLocalModules(modules)) step = 'modules'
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
          {step === 'modules' && (
            <ModulesStep
              onNext={() => {
                ensureNonce()
                go('prompt')
              }}
            />
          )}
          {step === 'prompt' && (
            <PromptStep onBack={() => go('modules')} onDone={() => go('paste')} />
          )}
          {step === 'paste' && <PasteStep onDecoded={() => go('data')} />}
          {step === 'data' && <DataStep />}
        </m.div>
      </AnimatePresence>
    </FlowFrame>
  )
}
