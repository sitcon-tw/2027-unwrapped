import { Collapsible as CollapsiblePrimitive } from '@base-ui/react/collapsible'
import { flowCopy } from '@unwrapped/content/copy/flow'
import { useMemo, useState } from 'react'

import { canUseGithubLogin } from '@/api/backend'
import { startGitHubLogin } from '@/auth/github'
import { useStore } from '@/data/store'
import {
  Button,
  Collapsible,
  CollapsiblePanel,
  ChevronIcon,
  Field,
  FieldDescription,
  FieldLabel,
  FieldRow,
  Input,
  PlusIcon,
  Switch,
} from '@/ui'

import { MODULES, type ModuleId, storyCount } from './modules'
import { hasLocalModules } from './prompt'
import { modulesScene } from './scenes'
import { addEmail, selectionParam, setEmail, setModule, setNickname, useFlow } from './state'
import { FlowActions, FlowSteps } from './flow-steps'
import { Enter, useFlowScene } from './ui'

type FlowKey = keyof typeof flowCopy

const COPY: Record<ModuleId, { name: FlowKey; gives: FlowKey; reads: FlowKey; sends: FlowKey }> = {
  github: {
    name: 'moduleGithub',
    gives: 'moduleGithubGives',
    reads: 'moduleGithubReads',
    sends: 'moduleGithubSends',
  },
  git: {
    name: 'moduleGit',
    gives: 'moduleGitGives',
    reads: 'moduleGitReads',
    sends: 'moduleGitSends',
  },
  agent: {
    name: 'moduleAgent',
    gives: 'moduleAgentGives',
    reads: 'moduleAgentReads',
    sends: 'moduleAgentSends',
  },
  shell: {
    name: 'moduleShell',
    gives: 'moduleShellGives',
    reads: 'moduleShellReads',
    sends: 'moduleShellSends',
  },
  semantic: {
    name: 'moduleSemantic',
    gives: 'moduleSemanticGives',
    reads: 'moduleSemanticReads',
    sends: 'moduleSemanticSends',
  },
  leaks: {
    name: 'moduleLeaks',
    gives: 'moduleLeaksGives',
    reads: 'moduleLeaksReads',
    sends: 'moduleLeaksSends',
  },
}

const fill = (text: string, key: string, value: string | number) =>
  text.replace(`{${key}}`, String(value))

/** F2 勾選模組 (storyboard §F2): the deal in three steps, then what to look back on. */
export function ModulesStep({ onNext }: { onNext: () => void }) {
  const modules = useFlow((s) => s.modules)
  const noAgent = useFlow((s) => s.noAgent)
  const scene = useMemo(() => modulesScene(modules), [modules])
  useFlowScene(scene)
  const count = storyCount(modules)

  return (
    <div className="flex flex-1 flex-col">
      <Enter at={0} className="mt-2">
        <FlowSteps variant="intro" current={1} />
      </Enter>
      <Enter at={80} className="mt-8">
        <div data-legible className="flex flex-col gap-1">
          <h1 className="text-2xl font-black text-cream">{flowCopy.modulesTitle.text}</h1>
          <p className="text-base text-cream-muted">{flowCopy.modulesIntro.text}</p>
        </div>
      </Enter>

      <ul className="mt-4 flex flex-col">
        {MODULES.map((id, i) => (
          <Enter key={id} as="li" at={160 + i * 60} className="border-b border-cream-line py-3">
            <ModuleRow id={id} on={modules[id]} disabled={id === 'semantic' && noAgent} />
          </Enter>
        ))}
      </ul>

      <div className="flex-1" />

      <Enter at={400}>
        <FlowActions
          aside={
            <p
              className="text-sm text-cream-muted tabular-nums"
              role="status"
              aria-live="polite"
              data-story-count
            >
              {fill(flowCopy.modulesStoryCount.text, 'count', count)}
            </p>
          }
        >
          <div className="grid flex-1">
            <Button
              variant="accent"
              size="lg"
              disabled={!hasLocalModules(modules)}
              onClick={onNext}
            >
              {flowCopy.next.text}
            </Button>
          </div>
        </FlowActions>
      </Enter>
    </div>
  )
}

/** One module: its name and switch, what it gives you, its extras, and what it reads. */
function ModuleRow({ id, on, disabled }: { id: ModuleId; on: boolean; disabled: boolean }) {
  const copy = COPY[id]
  return (
    <div className="flex flex-col gap-1">
      <Field disabled={disabled} data-legible>
        <FieldRow spread>
          <span className="text-lg font-bold">{flowCopy[copy.name].text}</span>
          <Switch
            checked={on}
            disabled={disabled}
            onCheckedChange={(checked) => setModule(id, checked)}
            data-module={id}
          />
        </FieldRow>
        <FieldDescription>
          {disabled ? flowCopy.moduleSemanticNeedsAgent.text : flowCopy[copy.gives].text}
        </FieldDescription>
      </Field>
      {id === 'github' && <GithubExtra on={on} />}
      {id === 'git' && on && <EmailFields />}
      <Collapsible>
        <DetailsTrigger />
        <CollapsiblePanel>
          <div data-legible className="flex flex-col gap-1 pb-1 text-sm">
            <p>{flowCopy[copy.reads].text}</p>
            <p>{flowCopy[copy.sends].text}</p>
          </div>
        </CollapsiblePanel>
      </Collapsible>
    </div>
  )
}

/**
 * The row's quiet disclosure: a small muted link-like trigger, so six of them read as one
 * repeated affordance under each payoff line rather than six headings.
 */
function DetailsTrigger() {
  return (
    <CollapsiblePrimitive.Trigger
      data-legible
      className="group flex min-h-11 w-fit cursor-pointer items-center gap-1 rounded-md text-sm font-medium text-cream-muted focus-ring motion-state hover:text-celestial"
    >
      {flowCopy.moduleDetails.text}
      <span
        aria-hidden="true"
        className="flex shrink-0 transition-transform duration-ui ease-enter group-data-panel-open:rotate-180 [&_svg]:size-4"
      >
        <ChevronIcon />
      </span>
    </CollapsiblePrimitive.Trigger>
  )
}

/**
 * GitHub row: log in (or who is logged in). Without a login the cards still need a name, so the
 * nickname field shows, and says that logging in would make it unnecessary.
 */
function GithubExtra({ on }: { on: boolean }) {
  const backend = useStore((s) => s.backend)
  const snapshot = useStore((s) => s.github.snapshot)
  const nickname = useStore((s) => s.payload.nickname)
  const modules = useFlow((s) => s.modules)
  const noAgent = useFlow((s) => s.noAgent)
  const [busy, setBusy] = useState(false)
  const canLogin = canUseGithubLogin(backend)

  const login = () => {
    setBusy(true)
    const search = new URLSearchParams({ modules: selectionParam(modules) })
    if (noAgent) search.set('mode', 'no-agent')
    startGitHubLogin({ returnTo: `/start?${search.toString()}` }).catch(() => setBusy(false))
  }

  if (on && snapshot) {
    return (
      <p data-legible className="pt-1 text-sm text-cream-muted">
        {fill(flowCopy.githubLoggedIn.text, 'login', snapshot.login)}
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-4 pt-2">
      {on && canLogin && (
        <div data-legible>
          <Button variant="secondary" onClick={login} disabled={busy}>
            {flowCopy.githubLogin.text}
          </Button>
        </div>
      )}
      <Field data-legible>
        <FieldLabel>{flowCopy.nicknameLabel.text}</FieldLabel>
        <FieldDescription>{flowCopy.nicknameHint.text}</FieldDescription>
        <Input
          value={nickname ?? ''}
          maxLength={24}
          autoComplete="nickname"
          onValueChange={(value) => setNickname(value)}
        />
      </Field>
    </div>
  )
}

/**
 * Local git: which addresses are yours. GitHub's come in on their own once logged in; with
 * none at all the collector falls back to `git config user.email`, so the field may stay empty.
 */
function EmailFields() {
  const emails = useFlow((s) => s.emails)
  const snapshot = useStore((s) => s.github.snapshot)
  const fromGithub = snapshot?.emails ?? []
  return (
    <div className="flex flex-col gap-2 pt-2">
      <Field data-legible>
        <FieldLabel>{flowCopy.emailLabel.text}</FieldLabel>
        <FieldDescription>{flowCopy.emailHint.text}</FieldDescription>
        {fromGithub.length > 0 ? (
          <div className="flex flex-col gap-1 text-sm text-cream-muted">
            <p className="font-bold">{flowCopy.emailFromGithub.text}</p>
            {fromGithub.map((e) => (
              <p key={e} className="break-all">
                {e}
              </p>
            ))}
          </div>
        ) : (
          <FieldDescription>{flowCopy.emailEmpty.text}</FieldDescription>
        )}
        <Input
          type="email"
          inputMode="email"
          autoComplete="email"
          value={emails[0] ?? ''}
          onValueChange={(value) => setEmail(0, value)}
        />
      </Field>
      {emails.slice(1).map((value, i) => (
        <Input
          key={i + 1}
          data-legible
          type="email"
          inputMode="email"
          aria-label={flowCopy.emailLabel.text}
          value={value}
          onValueChange={(v) => setEmail(i + 1, v)}
        />
      ))}
      <div data-legible>
        <Button variant="ghost" onClick={addEmail}>
          <PlusIcon />
          {flowCopy.emailAdd.text}
        </Button>
      </div>
    </div>
  )
}
