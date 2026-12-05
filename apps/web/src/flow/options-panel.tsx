// F3's options: one quiet secondary button that opens the module switches (each with its payoff
// and 會讀什麼？) and the extra commit addresses. Everything is on by default, so most people
// never open it; the prompt above follows every change live.

import { Collapsible as CollapsiblePrimitive } from '@base-ui/react/collapsible'
import { flowCopy } from '@unwrapped/content/copy/flow'
import { useState } from 'react'

import {
  Button,
  ChevronIcon,
  CollapsiblePanel,
  Field,
  FieldDescription,
  FieldLabel,
  FieldRow,
  Input,
  PlusIcon,
  Switch,
  cn,
} from '@/ui'

import { Details } from './details'
import { LOCAL_MODULES, type LocalModule, type ModuleSelection, storyCount } from './modules'
import { isPlainEmail } from './prompt'
import { addEmail, setEmail, setModule, useFlow } from './state'

type FlowKey = keyof typeof flowCopy

const COPY: Record<LocalModule, { name: FlowKey; gives: FlowKey; reads: FlowKey; sends: FlowKey }> =
  {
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

export function OptionsPanel({
  modules,
  github,
  semanticUnavailable,
}: {
  modules: ModuleSelection
  /** A confirmed GitHub snapshot: the GitHub story counts. */
  github: boolean
  /** The terminal path has no agent to label anything. */
  semanticUnavailable: boolean
}) {
  const effective = {
    ...modules,
    github,
    semantic: modules.semantic && !semanticUnavailable,
  }
  // The collector needs at least one module: the last one on cannot be switched off.
  const onCount = LOCAL_MODULES.filter((m) => effective[m]).length
  const [open, setOpen] = useState(false)
  return (
    <CollapsiblePrimitive.Root open={open} onOpenChange={setOpen} data-options>
      <div data-legible className="-ml-5">
        <CollapsiblePrimitive.Trigger
          render={<Button variant="ghost" />}
          data-options-toggle
        >
          {flowCopy.optionsToggle.text}
          <span
            aria-hidden="true"
            className={cn(
              'flex shrink-0 transition-transform duration-ui ease-enter',
              open && 'rotate-180',
            )}
          >
            <ChevronIcon />
          </span>
        </CollapsiblePrimitive.Trigger>
      </div>
      <CollapsiblePanel>
        <div className="flex flex-col pt-2">
          <p data-legible className="text-sm text-cream-muted">
            {flowCopy.modulesIntro.text}
          </p>
          <ul className="mt-2 flex flex-col">
            {LOCAL_MODULES.map((id) => (
              <li key={id} className="border-b border-cream-line py-3">
                <ModuleRow
                  id={id}
                  on={effective[id]}
                  disabled={id === 'semantic' && semanticUnavailable}
                  locked={effective[id] && onCount === 1}
                />
              </li>
            ))}
          </ul>
          <p
            data-legible
            role="status"
            aria-live="polite"
            data-story-count
            className="pt-3 text-sm text-cream-muted tabular-nums"
          >
            {fill(flowCopy.modulesStoryCount.text, 'count', storyCount(effective))}
          </p>
        </div>
      </CollapsiblePanel>
    </CollapsiblePrimitive.Root>
  )
}

/** One module: its name and switch, what it gives you, its extras, and what it reads. */
function ModuleRow({
  id,
  on,
  disabled,
  locked,
}: {
  id: LocalModule
  on: boolean
  disabled: boolean
  locked: boolean
}) {
  const copy = COPY[id]
  return (
    <div className="flex flex-col gap-1">
      <Field disabled={disabled} data-legible>
        <FieldRow spread>
          <span className="text-lg font-bold">{flowCopy[copy.name].text}</span>
          <Switch
            checked={on}
            disabled={disabled || locked}
            onCheckedChange={(checked) => setModule(id, checked)}
            data-module={id}
          />
        </FieldRow>
        <FieldDescription>
          {disabled ? flowCopy.moduleSemanticNeedsAgent.text : flowCopy[copy.gives].text}
        </FieldDescription>
      </Field>
      {id === 'git' && on && <ExtraEmails />}
      <Details reads={flowCopy[copy.reads].text} sends={flowCopy[copy.sends].text} />
    </div>
  )
}

/**
 * Commit addresses the collector cannot find on its own (a work or school address set only on
 * another machine). Optional; an address that is not plain never reaches the command.
 */
function ExtraEmails() {
  const emails = useFlow((s) => s.emails)
  return (
    <div className="flex flex-col gap-2 pt-2" data-extra-emails>
      {emails.map((value, i) => {
        const invalid = value.trim() !== '' && !isPlainEmail(value)
        return (
          <Field key={i} invalid={invalid} data-legible>
            {i === 0 && (
              <>
                <FieldLabel>{flowCopy.emailLabel.text}</FieldLabel>
                <FieldDescription>{flowCopy.emailHint.text}</FieldDescription>
              </>
            )}
            <Input
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={254}
              value={value}
              aria-label={i === 0 ? undefined : flowCopy.emailLabel.text}
              aria-invalid={invalid || undefined}
              onValueChange={(v) => setEmail(i, v)}
            />
            {invalid && (
              <p className="text-sm font-medium text-signal">{flowCopy.emailInvalid.text}</p>
            )}
          </Field>
        )
      })}
      <div data-legible className="-ml-5">
        <Button variant="ghost" onClick={addEmail}>
          <PlusIcon />
          {flowCopy.emailAdd.text}
        </Button>
      </div>
    </div>
  )
}
