import { useNavigate } from '@tanstack/react-router'
import { AnimatePresence, m } from 'motion/react'
import { useEffect, useMemo } from 'react'

import { storyMusic } from '@/audio/story-music'
import { useStore } from '@/data/store'
import { enterFlow } from '@/flow/agents'
import { DataStep } from '@/flow/data-step'
import { ExportStep } from '@/flow/export-step'
import { FlowSteps } from '@/flow/flow-steps'
import { GithubStep } from '@/flow/github-step'
import { MemoryPasteStep, MemoryPromptStep } from '@/flow/memory-step'
import { PasteStep } from '@/flow/paste-step'
import { PromptStep } from '@/flow/prompt-step'
import { scopeStore, setScope, setWebMethod, useScope } from '@/flow/scope'
import { ScopeStep } from '@/flow/scope-step'
import {
  adoptedScope,
  afterScope,
  indicatorParts,
  neighbours,
  scopeOfStep,
  stepsFor,
  type StartStep,
} from '@/flow/sequence'
import { ensureNonce, setNoAgent } from '@/flow/state'
import { Enter, FlowFrame } from '@/flow/ui'
import { WebStep } from '@/flow/web-step'

import { startRoute, type StartSearch } from './route'

/**
 * /start, every step in one route so they hand over inside one AnimatePresence. The steps
 * follow from the scope choices (flow/sequence.ts): the scopes, then GitHub, the coding agent
 * and the web AI, each only when chosen; the stories come after the last.
 */
export function StartPage() {
  const search: StartSearch = startRoute.useSearch()
  const navigate = useNavigate()
  const hasPayload = useStore((s) => s.payload.payload !== null)
  const scopes = useScope((s) => s.scopes)
  const webMethod = useScope((s) => s.webMethod)

  const noAgent = search.mode === 'no-agent'
  useEffect(() => {
    setNoAgent(noAgent)
    // ?mode=no-agent (a direct link) preselects the terminal on the prompt step; the normal
    // entry keeps the session's pick.
    enterFlow(noAgent)
  }, [noAgent])

  // A link straight to a step (a bookmark, `/start?step=paste`) whose part is not chosen picks
  // that part (and, for the web AI, that method); the other choices stay as they are.
  const linked = search.step ? adoptedScope(search.step) : null
  const adopt =
    linked &&
    (!scopes[linked.scope] || (linked.webMethod !== null && linked.webMethod !== webMethod))
      ? linked
      : null
  const adoptScope = adopt?.scope ?? null
  const adoptMethod = adopt?.webMethod ?? null
  // Kept when the URL names a new step, not whenever the choices change: a method switched on
  // the way to another step (the export's 先用記憶版) must not be switched back meanwhile.
  const urlStep = search.step
  useEffect(() => {
    const want = urlStep ? adoptedScope(urlStep) : null
    if (!want) return
    const now = scopeStore.getState()
    if (!now.scopes[want.scope]) setScope(want.scope, true)
    if (want.webMethod && want.webMethod !== now.webMethod) setWebMethod(want.webMethod)
  }, [urlStep])
  const chosen = useMemo(
    () => (adoptScope ? { ...scopes, [adoptScope]: true } : scopes),
    [adoptScope, scopes],
  )
  const steps = useMemo(
    () => stepsFor(chosen, adoptMethod ?? webMethod),
    [chosen, adoptMethod, webMethod],
  )
  let step: StartStep = search.step ?? 'scope'
  // A step the choices do not include (a reload that lost them, an edited URL): start over.
  if (!steps.includes(step)) step = 'scope'
  // The data view needs a decoded string; without one, the paste step.
  if (step === 'data' && !hasPayload) step = 'paste'

  // The data view hands over to the stories: fetch their chunk now so it never waits (D2).
  useEffect(() => {
    if (step === 'data' || step === 'memory-paste' || step === 'export')
      void import('../story/view').catch(() => undefined)
  }, [step])

  const go = (next: StartStep | null) => {
    if (next === null) {
      // Inside the tap: iOS only lets a gesture start audio.
      storyMusic.unlock()
      void navigate({ to: '/story' })
      return
    }
    void navigate({
      to: '/start',
      search: { ...(noAgent ? { mode: 'no-agent' } : {}), step: next },
    })
  }
  const { prev, next } = neighbours(steps, step)
  const back = () => (prev ? go(prev) : void navigate({ to: '/' }))
  const forward = () => go(next)

  // The indicator stays mounted across the steps, outside their hand-over, so it advances in
  // place (the line fills, the next ring lights) instead of leaving and re-entering each page.
  const parts = indicatorParts(chosen)
  const current = parts.indexOf(scopeOfStep(step)) + 1
  const afterData = neighbours(steps, 'data').next

  return (
    <FlowFrame route="start">
      <AnimatePresence mode="popLayout">
        {step !== 'scope' && (
          <Enter key="flow-steps" at={0} className="mt-2">
            <FlowSteps variant="compact" parts={parts} current={current} />
          </Enter>
        )}
      </AnimatePresence>
      <AnimatePresence mode="popLayout">
        <m.div key={step} className="flex flex-1 flex-col" data-step={step}>
          {step === 'scope' && (
            <ScopeStep
              onBack={() => void navigate({ to: '/' })}
              onNext={() => {
                const chosen = scopeStore.getState()
                go(neighbours(stepsFor(chosen.scopes, chosen.webMethod), 'scope').next)
              }}
            />
          )}
          {step === 'github' && <GithubStep onBack={back} onNext={forward} />}
          {step === 'prompt' && (
            <PromptStep
              onBack={back}
              onDone={() => {
                ensureNonce()
                go('paste')
              }}
              onSkip={() => go(afterScope(steps, 'local'))}
            />
          )}
          {step === 'paste' && (
            <PasteStep onDecoded={() => go('data')} onBack={() => go('prompt')} />
          )}
          {step === 'data' && <DataStep onNext={afterData ? () => go(afterData) : undefined} />}
          {step === 'web' && (
            <WebStep
              onBack={back}
              onPick={(method) => go(method === 'memory' ? 'memory' : 'export')}
            />
          )}
          {step === 'export' && (
            <ExportStep
              onBack={() => go('web')}
              onNext={forward}
              onUseMemory={() => {
                setWebMethod('memory')
                go('memory')
              }}
            />
          )}
          {step === 'memory' && (
            <MemoryPromptStep onBack={() => go('web')} onDone={() => go('memory-paste')} />
          )}
          {step === 'memory-paste' && (
            <MemoryPasteStep onBack={() => go('memory')} onNext={forward} />
          )}
        </m.div>
      </AnimatePresence>
    </FlowFrame>
  )
}
