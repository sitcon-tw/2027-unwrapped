import { createRoute, useNavigate } from '@tanstack/react-router'
import { AnimatePresence, m } from 'motion/react'
import { useEffect } from 'react'

import { rootRoute } from '@/app/root-route'
import { useStore } from '@/data/store'
import { enterFlow } from '@/flow/agents'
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

export const START_STEPS = ['modules', 'prompt', 'paste', 'data'] as const
export type StartStep = (typeof START_STEPS)[number]

export interface StartSearch {
  step?: StartStep
  mode?: 'no-agent'
  /** Switches carried through the GitHub round trip (`github,git,…`); read once, then dropped. */
  modules?: string
}

function validateSearch(raw: Record<string, unknown>): StartSearch {
  const out: StartSearch = {}
  if (typeof raw.step === 'string' && (START_STEPS as readonly string[]).includes(raw.step)) {
    out.step = raw.step as StartStep
  }
  if (raw.mode === 'no-agent') out.mode = 'no-agent'
  if (typeof raw.modules === 'string' && /^[a-z,]{0,64}$/.test(raw.modules)) {
    out.modules = raw.modules
  }
  return out
}

/** F2–F5 in one route, so the steps hand over inside one AnimatePresence. */
function StartPage() {
  const search: StartSearch = startRoute.useSearch()
  const navigate = useNavigate()
  const hasPayload = useStore((s) => s.payload.payload !== null)
  const modules = useFlow((s) => s.modules)

  const noAgent = search.mode === 'no-agent'
  useEffect(() => {
    setNoAgent(noAgent)
    // 「我沒有 agent」 preselects the terminal on F3; the normal entry keeps the session's pick.
    enterFlow(noAgent)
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
