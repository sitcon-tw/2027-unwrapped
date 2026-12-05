import { flowCopy } from '@unwrapped/content/copy/flow'
import { AnimatePresence, m } from 'motion/react'
import { type ReactNode, useEffect, useId, useMemo, useState } from 'react'

import { useStore } from '@/data/store'
import { duration, seconds } from '@/styles/motion'
import {
  Button,
  CheckIcon,
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
  ToastIcon,
  useToast,
} from '@/ui'

import { AGENT_NAME, AgentPicker } from './agent-picker'
import { type AgentId, dropsSemantic, promptInputFor, setAgent, useAgent } from './agents'
import { AgentLogo, ClipboardIcon, HourglassIcon, LockIcon } from './flow-icons'
import { FlowActions, FlowSteps } from './flow-steps'
import { buildPrompt, buildPromptLines, COLLECTOR_NAME, lineSegments } from './prompt'
import { promptScene } from './scenes'
import { ensureNonce, markCopied, useFlow } from './state'
import { Enter, useFlowScene } from './ui'

/** Write to the clipboard; falls back to a hidden textarea where the async API is missing. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.className = 'fixed opacity-0'
    document.body.append(area)
    area.select()
    let ok = false
    try {
      ok = document.execCommand('copy')
    } catch {
      ok = false
    }
    area.remove()
    return ok
  }
}

/** At most one line per agent, where its own permission flow would otherwise stop the run. */
const HINT: Record<AgentId, string> = {
  'claude-code': flowCopy.hintClaudeCode.text,
  codex: flowCopy.hintCodex.text,
  gemini: flowCopy.hintGemini.text,
  cursor: flowCopy.hintCursor.text,
  copilot: flowCopy.hintCopilot.text,
  other: flowCopy.hintOther.text,
  terminal: flowCopy.hintTerminal.text,
}

const fill = (text: string, key: string, value: string) => text.replace(`{${key}}`, value)

/**
 * F3 (storyboard §F3): which agent, then three steps for it around one big copy button. The
 * prompt is the same for every agent; the terminal gets the one npx line instead.
 */
export function PromptStep({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const modules = useFlow((s) => s.modules)
  const manual = useFlow((s) => s.emails)
  const githubEmails = useStore((s) => s.github.snapshot?.emails)
  const nonce = useFlow((s) => s.nonce)
  const agent = useAgent()
  // Agent already known when the page opened (earlier pick, or home's 「我沒有 agent」).
  const [pickedBefore] = useState(agent !== null)
  const [copiedText, setCopiedText] = useState<string | null>(null)
  const titleId = useId()
  // Normally issued when leaving F2; a direct visit (or a reload) issues it here.
  useEffect(() => {
    ensureNonce()
  }, [])
  const scene = useMemo(() => promptScene(), [])
  useFlowScene(scene)
  const toast = useToast()

  const input = useMemo(
    () =>
      promptInputFor(agent, {
        modules,
        nonce: nonce ?? 0,
        emails: [...(githubEmails ?? []), ...manual],
      }),
    [agent, modules, nonce, githubEmails, manual],
  )
  const lines = useMemo(() => buildPromptLines(input), [input])
  const text = useMemo(() => buildPrompt(input), [input])
  const copied = copiedText === text

  const copy = async () => {
    if (nonce === null) return
    if (!(await copyText(text))) return
    markCopied()
    setCopiedText(text)
    toast.add({
      title: flowCopy.promptCopied.text,
      description: (
        <ToastIcon>
          <CheckIcon />
        </ToastIcon>
      ),
    })
  }

  return (
    <div className="flex flex-1 flex-col">
      <Enter at={0} className="mt-2">
        <FlowSteps variant="compact" current={2} />
      </Enter>
      <Enter at={80} className="mt-8">
        <h1 id={titleId} data-legible className="text-2xl font-black text-cream">
          {flowCopy.promptTitle.text}
        </h1>
      </Enter>
      <Enter at={160} className="mt-4">
        <AgentPicker value={agent} onChange={setAgent} labelledBy={titleId} />
      </Enter>

      {agent !== null && nonce !== null && (
        <Enter at={pickedBefore ? 240 : 0} className="mt-8">
          <AgentSteps
            agent={agent}
            lines={lines}
            copied={copied}
            onCopy={() => void copy()}
            dropsSemantic={dropsSemantic(agent, modules.semantic)}
          />
        </Enter>
      )}

      <div className="flex-1" />

      <Enter at={480}>
        <FlowActions>
          <Button variant="secondary" size="lg" onClick={onBack}>
            {flowCopy.back.text}
          </Button>
          <div className="grid flex-1">
            <Button variant="accent" size="lg" onClick={onDone}>
              {flowCopy.promptDone.text}
            </Button>
          </div>
        </FlowActions>
      </Enter>
    </div>
  )
}

/** Open, paste, wait: tailored to the pick, with the copy button as the hero of step 2. */
function AgentSteps({
  agent,
  lines,
  copied,
  onCopy,
  dropsSemantic,
}: {
  agent: AgentId
  lines: string[]
  copied: boolean
  onCopy: () => void
  dropsSemantic: boolean
}) {
  const terminal = agent === 'terminal'
  const name = agent === 'other' ? flowCopy.agentYours.text : AGENT_NAME[agent]
  return (
    <div className="flex flex-col gap-6" data-agent-steps={agent}>
      <ol aria-label={flowCopy.promptStepsLabel.text} className="flex flex-col gap-5">
        <StepItem icon={<AgentLogo agent={agent} />}>
          <Swap id={agent}>
            {terminal
              ? flowCopy.promptOpenTerminal.text
              : fill(flowCopy.promptOpen.text, 'agent', name)}
          </Swap>
        </StepItem>
        <StepItem icon={<ClipboardIcon />}>
          <span>{terminal ? flowCopy.promptPasteTerminal.text : flowCopy.promptPaste.text}</span>
          {terminal && <PromptBlock lines={lines} />}
          <CopyButton copied={copied} onCopy={onCopy} />
          <Swap
            id={agent}
            className="text-sm font-medium text-pretty text-celestial"
            data-agent-hint
          >
            {HINT[agent]}
          </Swap>
          {dropsSemantic && (
            <p className="text-sm font-medium text-pretty text-cream-muted">
              {flowCopy.promptNoSemantic.text}
            </p>
          )}
        </StepItem>
        <StepItem icon={<HourglassIcon />} last>
          <span>{terminal ? flowCopy.promptWaitTerminal.text : flowCopy.promptWait.text}</span>
        </StepItem>
      </ol>

      <div data-legible className="flex flex-col gap-1">
        <p className="flex items-start gap-2 text-sm text-pretty text-cream-muted">
          <LockIcon className="mt-0.5 size-4 shrink-0 text-celestial" />
          <span>{fill(flowCopy.promptSummary.text, 'tool', COLLECTOR_NAME)}</span>
        </p>
        {!terminal && (
          <Collapsible>
            <CollapsibleTrigger data-show-prompt>{flowCopy.promptShow.text}</CollapsibleTrigger>
            <CollapsiblePanel keepMounted>
              <PromptBlock lines={lines} />
            </CollapsiblePanel>
          </Collapsible>
        )}
      </div>
    </div>
  )
}

/** One numbered step: a ring with its picture, a hairline down to the next, then its content. */
function StepItem({
  icon,
  last = false,
  children,
}: {
  icon: ReactNode
  last?: boolean
  children: ReactNode
}) {
  return (
    <li data-legible className="relative flex gap-4">
      {!last && (
        <span aria-hidden="true" className="absolute top-11 -bottom-4 left-5 w-px bg-cream-line" />
      )}
      <span
        aria-hidden="true"
        className="flex size-10 shrink-0 items-center justify-center rounded-full border border-cream-line bg-navy text-cream [&_svg]:size-5"
      >
        {icon}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-3 pt-2 text-base font-bold text-pretty text-cream">
        {children}
      </div>
    </li>
  )
}

/** Agent-specific text crossfades when the pick changes; the layout stays put. */
function Swap({
  id,
  className,
  children,
  ...rest
}: {
  id: string
  className?: string
  children: ReactNode
  'data-agent-hint'?: boolean
}) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <m.p
        key={id}
        className={className}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { duration: seconds(duration.ui) } }}
        exit={{ opacity: 0, transition: { duration: seconds(duration.exitFast) } }}
        {...rest}
      >
        {children}
      </m.p>
    </AnimatePresence>
  )
}

/** The hero: one big target that puts the whole prompt on the clipboard. */
function CopyButton({ copied, onCopy }: { copied: boolean; onCopy: () => void }) {
  return (
    <button
      type="button"
      onClick={onCopy}
      data-copy
      data-copied={copied || undefined}
      className="flex min-h-16 w-full motion-press cursor-pointer items-center justify-center gap-3 rounded-lg border-2 border-orbit bg-navy-deep px-5 text-lg font-bold text-cream focus-ring motion-state hover:border-celestial data-copied:border-celestial [&_svg]:size-6 [&_svg]:text-celestial"
    >
      {copied ? <CheckIcon /> : <ClipboardIcon />}
      {flowCopy.promptCopy.text}
    </button>
  )
}

/**
 * The prompt as code. Lines wrap at spaces (and between CJK characters) but never inside a
 * token such as `collect` or `--modules`: those are nowrap runs, and a token wider than the box
 * scrolls sideways instead of breaking.
 */
function PromptBlock({ lines }: { lines: string[] }) {
  return (
    <div
      data-prompt
      data-legible
      role="region"
      aria-label={flowCopy.promptShow.text}
      className="max-h-80 overflow-auto rounded-md border border-cream-line bg-navy-deep p-4 text-sm font-medium text-cream"
      // Keyboard users must be able to scroll a long prompt.
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
    >
      <div className="flex flex-col gap-2">
        {lines.map((line, i) => (
          <p key={`${i}:${line}`} className="break-normal">
            {lineSegments(line).map((seg, j) =>
              seg.code ? (
                <code key={j} data-token className="whitespace-nowrap">
                  {seg.text}
                </code>
              ) : (
                <span key={j}>{seg.text}</span>
              ),
            )}
          </p>
        ))}
      </div>
    </div>
  )
}
