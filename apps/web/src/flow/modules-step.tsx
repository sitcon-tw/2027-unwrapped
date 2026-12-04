import { flowCopy } from '@unwrapped/content/copy/flow'
import { useMemo, useState } from 'react'

import { canUseGithubLogin } from '@/api/backend'
import { startGitHubLogin } from '@/auth/github'
import { useStore } from '@/data/store'
import {
  Button,
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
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
import {
  addEmail,
  selectionParam,
  setEmail,
  setModule,
  setNickname,
  useFlow,
} from './state'
import { Enter, StepDots, useFlowScene } from './ui'

type FlowKey = keyof typeof flowCopy

const COPY: Record<ModuleId, { name: FlowKey; reads: FlowKey; sends: FlowKey }> = {
  github: { name: 'moduleGithub', reads: 'moduleGithubReads', sends: 'moduleGithubSends' },
  git: { name: 'moduleGit', reads: 'moduleGitReads', sends: 'moduleGitSends' },
  agent: { name: 'moduleAgent', reads: 'moduleAgentReads', sends: 'moduleAgentSends' },
  shell: { name: 'moduleShell', reads: 'moduleShellReads', sends: 'moduleShellSends' },
  semantic: {
    name: 'moduleSemantic',
    reads: 'moduleSemanticReads',
    sends: 'moduleSemanticSends',
  },
  leaks: { name: 'moduleLeaks', reads: 'moduleLeaksReads', sends: 'moduleLeaksSends' },
}

const fill = (text: string, key: string, value: string | number) =>
  text.replace(`{${key}}`, String(value))

/** F2 勾選模組 (storyboard §F2). */
export function ModulesStep({ onNext }: { onNext: () => void }) {
  const modules = useFlow((s) => s.modules)
  const noAgent = useFlow((s) => s.noAgent)
  const scene = useMemo(() => modulesScene(modules), [modules])
  useFlowScene(scene)
  const count = storyCount(modules)

  return (
    <div className="flex flex-1 flex-col">
      <Enter at={0} className="mt-2">
        <StepDots current={1} />
      </Enter>
      <Enter at={80} className="mt-4">
        <h1 className="text-2xl font-black text-cream">{flowCopy.modulesTitle.text}</h1>
      </Enter>

      <ul className="mt-6 flex flex-col gap-1">
        {MODULES.map((id, i) => (
          <Enter key={id} as="li" at={160 + i * 60} className="border-b border-cream-line py-2">
            <ModuleRow id={id} on={modules[id]} disabled={id === 'semantic' && noAgent} />
          </Enter>
        ))}
      </ul>

      <div className="flex-1" />

      <Enter at={400} className="sticky bottom-0 mt-6 flex items-center gap-4 pb-2">
        <p
          className="shrink-0 text-sm text-cream-muted tabular-nums"
          role="status"
          aria-live="polite"
        >
          {fill(flowCopy.modulesStoryCount.text, 'count', count)}
        </p>
        <div className="grid flex-1">
          <Button
            variant="primary"
            size="lg"
            disabled={!hasLocalModules(modules)}
            onClick={onNext}
          >
            {flowCopy.next.text}
          </Button>
        </div>
      </Enter>
    </div>
  )
}

function ModuleRow({ id, on, disabled }: { id: ModuleId; on: boolean; disabled: boolean }) {
  const copy = COPY[id]
  return (
    <div className="flex flex-col">
      <Field disabled={disabled}>
        <FieldRow spread>
          <span className="font-bold">{flowCopy[copy.name].text}</span>
          <Switch
            checked={on}
            disabled={disabled}
            onCheckedChange={(checked) => setModule(id, checked)}
            data-module={id}
          />
        </FieldRow>
      </Field>
      {id === 'github' && <GithubExtra on={on} />}
      {id === 'git' && on && <EmailFields />}
      <Collapsible>
        <CollapsibleTrigger>{flowCopy.moduleDetails.text}</CollapsibleTrigger>
        <CollapsiblePanel>
          <div className="flex flex-col gap-1 pb-2">
            <p>{flowCopy[copy.reads].text}</p>
            <p>{flowCopy[copy.sends].text}</p>
          </div>
        </CollapsiblePanel>
      </Collapsible>
    </div>
  )
}

/** GitHub row: log in (or who is logged in); without GitHub, the nickname for the cards. */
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
      <p className="pb-2 text-sm text-cream-muted">
        {fill(flowCopy.githubLoggedIn.text, 'login', snapshot.login)}
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-3 pb-2">
      {on && canLogin && (
        <Button variant="secondary" onClick={login} disabled={busy}>
          {flowCopy.githubLogin.text}
        </Button>
      )}
      <Field>
        <FieldLabel>{flowCopy.nicknameLabel.text}</FieldLabel>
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

/** Local git: which addresses to keep commits for. GitHub's addresses are added on their own. */
function EmailFields() {
  const emails = useFlow((s) => s.emails)
  const snapshot = useStore((s) => s.github.snapshot)
  return (
    <div className="flex flex-col gap-2 pb-2">
      <Field>
        <FieldLabel>{flowCopy.emailLabel.text}</FieldLabel>
        <FieldDescription>{flowCopy.emailHint.text}</FieldDescription>
        {snapshot?.emails.map((e) => (
          <p key={e} className="text-sm break-all text-cream-muted">
            {e}
          </p>
        ))}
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
          type="email"
          inputMode="email"
          aria-label={flowCopy.emailLabel.text}
          value={value}
          onValueChange={(v) => setEmail(i + 1, v)}
        />
      ))}
      <div>
        <Button variant="ghost" onClick={addEmail}>
          <PlusIcon />
          {flowCopy.emailAdd.text}
        </Button>
      </div>
    </div>
  )
}
