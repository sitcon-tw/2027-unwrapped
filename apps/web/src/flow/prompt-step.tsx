import { Collapsible as CollapsiblePrimitive } from '@base-ui/react/collapsible'
import { flowCopy } from '@unwrapped/content/copy/flow'
import { AnimatePresence, m } from 'motion/react'
import { type ReactNode, useEffect, useId, useMemo, useState } from 'react'

import { duration, seconds } from '@/styles/motion'
import { Button, CheckIcon, CollapsiblePanel, ToastIcon, useToast } from '@/ui'

import { AGENT_NAME, AgentPicker } from './agent-picker'
import { type AgentId, promptInputFor, setAgent, useAgent } from './agents'
import { AgentLogo } from './agent-logo'
import { copyText } from './clipboard'
import { DisclosureToggle } from './disclosure-toggle'
import { ClipboardIcon, HourglassIcon } from './flow-icons'
import { StepBar } from './flow-steps'
import { commandLogin, useConfirmed, useIdentity } from './identity'
import { OptionsPanel } from './options-panel'
import { buildPrompt, buildPromptLines, lineSegments } from './prompt'
import { promptScene } from './scenes'
import { ensureNonce, markCopied, useFlow } from './state'
import { TradeoffSheet } from './tradeoff-sheet'
import { BrowserOnlyNote } from './browser-only-note'
import { Enter, useFlowScene } from './ui'

/** At most one line per agent, where its own permission flow would otherwise stop the run. */
const HINT: Record<AgentId | 'none', string> = {
  none: flowCopy.hintOther.text,
  'claude-code': flowCopy.hintClaudeCode.text,
  codex: flowCopy.hintCodex.text,
  gemini: flowCopy.hintGemini.text,
  cursor: flowCopy.hintCursor.text,
  copilot: flowCopy.hintCopilot.text,
  antigravity: flowCopy.hintAntigravity.text,
  windsurf: flowCopy.hintWindsurf.text,
  opencode: flowCopy.hintOpencode.text,
  kiro: flowCopy.hintKiro.text,
  cline: flowCopy.hintCline.text,
  other: flowCopy.hintOther.text,
  terminal: flowCopy.hintTerminal.text,
}

const fill = (text: string, key: string, value: string) => text.replace(`{${key}}`, value)

/**
 * F3 (storyboard §F3): the prompt is ready at once, with every module on. Three steps around one
 * big copy button; picking an agent only tailors the steps and the hint. The prompt is the same
 * for every agent; the terminal gets the one npx line instead. Options stay folded away.
 * Picking 「沒有 agent」 is a second-best path, so its trade-off sheet comes first. With it picked,
 * the one-line command is still there to run, and right above it a way to skip this part.
 * Skipping asks first too, in the same kind of sheet.
 */
export function PromptStep({
  onBack,
  onDone,
  onSkip,
}: {
  onBack: () => void
  onDone: () => void
  onSkip: () => void
}) {
  const modules = useFlow((s) => s.modules)
  const extras = useFlow((s) => s.emails)
  const nonce = useFlow((s) => s.nonce)
  const github = useIdentity(commandLogin)
  const confirmed = useConfirmed()
  const agent = useAgent()
  const [copiedText, setCopiedText] = useState<string | null>(null)
  const [skipping, setSkipping] = useState(false)
  // Picking 「沒有 agent」 is a second-best path: its sheet comes first, the pick only after.
  const [terminalAsk, setTerminalAsk] = useState(false)
  const pick = (next: AgentId) => {
    if (next === 'terminal' && agent !== 'terminal') setTerminalAsk(true)
    else setAgent(next)
  }
  const pickId = useId()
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
        github,
        emails: extras,
      }),
    [agent, modules, nonce, github, extras],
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
      <Enter at={80} className="mt-8">
        <h1 data-legible className="text-2xl font-black text-cream">
          {flowCopy.promptTitle.text}
        </h1>
      </Enter>
      <Enter at={160} className="mt-4 flex flex-col gap-2">
        <p id={pickId} data-legible className="text-sm font-bold text-cream-muted">
          {flowCopy.promptPick.text}
        </p>
        <AgentPicker value={agent} onChange={pick} labelledBy={pickId} />
      </Enter>

      {nonce !== null && (
        <Enter at={240} className="mt-8">
          <AgentSteps
            agent={agent}
            lines={lines}
            copied={copied}
            onCopy={() => void copy()}
            onSkip={() => setSkipping(true)}
          />
        </Enter>
      )}
      <Enter at={320} className="mt-4">
        <OptionsPanel
          modules={modules}
          github={confirmed !== null}
          semanticUnavailable={agent === 'terminal'}
        />
      </Enter>

      <div className="flex-1" />

      <TradeoffSheet
        kind="skip-local"
        open={skipping}
        onClose={() => setSkipping(false)}
        onCancel={() => setSkipping(false)}
        onConfirm={() => {
          setSkipping(false)
          onSkip()
        }}
      />
      <TradeoffSheet
        kind="terminal"
        open={terminalAsk}
        onClose={() => setTerminalAsk(false)}
        onCancel={() => setTerminalAsk(false)}
        onConfirm={() => {
          setTerminalAsk(false)
          setAgent('terminal')
        }}
      />

      <StepBar at={480} note={<BrowserOnlyNote />}>
        <Button variant="secondary" size="lg" onClick={onBack}>
          {flowCopy.back.text}
        </Button>
        <Button variant="accent" size="lg" onClick={onDone}>
          {flowCopy.promptDone.text}
        </Button>
      </StepBar>
    </div>
  )
}

/**
 * Open, paste, wait, with the copy button as the hero of step 2. Without a pick the steps are
 * generic (「你的 agent」); a pick tailors the first line and the hint.
 */
function AgentSteps({
  agent,
  lines,
  copied,
  onCopy,
  onSkip,
}: {
  agent: AgentId | null
  lines: string[]
  copied: boolean
  onCopy: () => void
  /** The terminal path's skip: opens the sheet. */
  onSkip: () => void
}) {
  const terminal = agent === 'terminal'
  const key = agent ?? 'none'
  const generic = agent === null || agent === 'other'
  return (
    <div className="flex flex-col gap-6" data-agent-steps={key}>
      <ol aria-label={flowCopy.promptStepsLabel.text} className="flex flex-col gap-5">
        <StepItem icon={<AgentLogo agent={agent ?? 'other'} />}>
          <Swap id={key}>
            {terminal
              ? flowCopy.promptOpenTerminal.text
              : generic
                ? flowCopy.promptOpenYours.text
                : fill(flowCopy.promptOpen.text, 'agent', AGENT_NAME[agent])}
          </Swap>
        </StepItem>
        <StepItem icon={<ClipboardIcon />}>
          <span>{terminal ? flowCopy.promptPasteTerminal.text : flowCopy.promptPaste.text}</span>
          {terminal && (
            <Button variant="ghost" onClick={onSkip} data-skip>
              {flowCopy.promptSkip.text}
            </Button>
          )}
          {terminal && <PromptBlock lines={lines} />}
          <CopyButton copied={copied} onCopy={onCopy} />
          {!terminal && <PromptPreview lines={lines} />}
          <Swap id={key} className="text-sm font-medium text-pretty text-celestial" data-agent-hint>
            {HINT[key]}
          </Swap>
        </StepItem>
        <StepItem icon={<HourglassIcon />} last>
          <span>{terminal ? flowCopy.promptWaitTerminal.text : flowCopy.promptWait.text}</span>
        </StepItem>
      </ol>
    </div>
  )
}

/**
 * The prompt one tap away, right under the button that copies it, for anyone who wants to read
 * it before pasting. Folded by default; the terminal path shows its one line openly instead.
 */
function PromptPreview({ lines }: { lines: string[] }) {
  const [open, setOpen] = useState(false)
  return (
    <CollapsiblePrimitive.Root open={open} onOpenChange={setOpen} className="flex flex-col gap-3">
      <div data-legible>
        <DisclosureToggle open={open} data-show-prompt>
          {flowCopy.promptShow.text}
        </DisclosureToggle>
      </div>
      <CollapsiblePanel keepMounted>
        <PromptBlock lines={lines} />
      </CollapsiblePanel>
    </CollapsiblePrimitive.Root>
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
        <span aria-hidden="true" className="absolute top-11 -bottom-4 left-5 w-px bg-hairline" />
      )}
      <span
        aria-hidden="true"
        className="flex size-10 shrink-0 items-center justify-center rounded-full border border-hairline bg-ink text-cream [&_svg]:size-5"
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
      className="flex min-h-16 w-full motion-press cursor-pointer items-center justify-center gap-3 rounded-lg border-2 border-orbit bg-surface px-5 text-lg font-bold text-cream focus-ring motion-state hover:border-celestial data-copied:border-celestial [&_svg]:size-6 [&_svg]:text-celestial"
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
      className="max-h-80 overflow-auto rounded-md border border-hairline bg-surface p-4 text-sm font-medium text-cream"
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
