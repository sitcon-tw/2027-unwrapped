import { flowCopy } from '@unwrapped/content/copy/flow'
import { type ReactNode, useMemo } from 'react'

import { revokeAndForget } from '@/auth/github'
import { store, updateSlice } from '@/data/store'
import { Button, CheckIcon, cn } from '@/ui'

import { AtIcon, ChatIcon, TerminalIcon } from './flow-icons'
import { StepBar } from './flow-steps'
import { setLogin } from './identity'
import { anyScope, type ScopeId, type Scopes, scopeStore, setScope, useScope } from './scope'
import { modulesScene } from './scenes'
import { useFlow } from './state'
import { Enter, useFlowScene } from './ui'

const CARDS: { id: ScopeId; title: string; what: string; icon: ReactNode }[] = [
  {
    id: 'github',
    title: flowCopy.scopeGithub.text,
    what: flowCopy.scopeGithubWhat.text,
    icon: <AtIcon />,
  },
  {
    id: 'local',
    title: flowCopy.scopeLocal.text,
    what: flowCopy.scopeLocalWhat.text,
    icon: <TerminalIcon />,
  },
  {
    id: 'web',
    title: flowCopy.scopeWeb.text,
    what: flowCopy.scopeWebWhat.text,
    icon: <ChatIcon />,
  },
]

/**
 * Forget what was brought for a part that is no longer chosen, so the stories only ever show
 * the parts the person picked (someone who comes back and unticks GitHub loses its data).
 */
export function pruneDeselected(scopes: Scopes): void {
  const s = store.getState()
  if (!scopes.github && (s.github.snapshot || s.github.token || s.github.identityTicket)) {
    void revokeAndForget()
    updateSlice('github', { status: 'idle', snapshot: null, identityTicket: null })
    setLogin('')
  }
  if (!scopes.local && s.payload.payload) {
    updateSlice('payload', { raw: null, payload: null, error: null })
  }
  if (!scopes.web && (s.webai.exportPayload || s.webai.memory)) {
    updateSlice('webai', { exportPayload: null, exportSummary: null, memory: null })
  }
}

/**
 * F2 範圍 (the first step of /start): which parts of 2026 to open. Several may be picked; at
 * least one must be. Each card says what it covers in the person's terms, never as "records".
 * Nothing is read yet: each part asks for its data in its own step, in flow order.
 */
export function ScopeStep({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  const scopes = useScope((s) => s.scopes)
  const modules = useFlow((s) => s.modules)
  const scene = useMemo(() => modulesScene(modules), [modules])
  useFlowScene(scene)
  const ready = anyScope(scopes)

  const start = () => {
    const chosen = scopeStore.getState().scopes
    if (!anyScope(chosen)) return
    pruneDeselected(chosen)
    onNext()
  }

  return (
    <div className="flex flex-1 flex-col">
      <Enter at={80} className="mt-8">
        <h1 data-legible className="text-2xl font-black text-balance text-cream">
          {flowCopy.scopeTitle.text}
        </h1>
      </Enter>
      <Enter at={160} className="mt-2">
        <p data-legible className="text-sm text-pretty text-cream-muted">
          {flowCopy.scopeLead.text}
        </p>
      </Enter>
      <Enter at={240} className="mt-6">
        <div className="flex flex-col gap-3" role="group" aria-label={flowCopy.scopeTitle.text}>
          {CARDS.map((card) => (
            <ScopeCard
              key={card.id}
              id={card.id}
              title={card.title}
              what={card.what}
              icon={card.icon}
              checked={scopes[card.id]}
              onToggle={() => setScope(card.id, !scopes[card.id])}
            />
          ))}
        </div>
      </Enter>

      <div className="flex-1" />

      <StepBar at={400} aside={ready ? undefined : flowCopy.scopeNone.text}>
        <Button variant="secondary" size="lg" onClick={onBack}>
          {flowCopy.back.text}
        </Button>
        <Button variant="accent" size="lg" disabled={!ready} onClick={start} data-scope-start>
          {flowCopy.scopeStart.text}
        </Button>
      </StepBar>
    </div>
  )
}

function ScopeCard({
  id,
  title,
  what,
  icon,
  checked,
  onToggle,
}: {
  id: ScopeId
  title: string
  what: string
  icon: ReactNode
  checked: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={onToggle}
      data-scope={id}
      data-legible
      className={cn(
        'group flex min-h-20 w-full motion-press cursor-pointer items-center gap-4 rounded-lg border bg-surface px-4 py-4 text-left focus-ring motion-state',
        checked ? 'border-orbit bg-orbit-wash' : 'border-hairline hover:border-cream-muted',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-full border bg-ink [&_svg]:size-5',
          checked ? 'border-orbit text-celestial' : 'border-hairline text-cream',
        )}
      >
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-lg font-bold text-cream">{title}</span>
        <span className="text-sm text-pretty text-cream-muted">{what}</span>
      </span>
      <span
        aria-hidden="true"
        className={cn(
          'flex size-6 shrink-0 items-center justify-center rounded-md border-2 motion-state [&_svg]:size-4',
          checked ? 'border-orbit bg-orbit text-cream' : 'border-cream-faint',
        )}
      >
        {checked && <CheckIcon />}
      </span>
    </button>
  )
}
