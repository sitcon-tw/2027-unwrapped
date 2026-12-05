import { flowCopy } from '@unwrapped/content/copy/flow'
import { useEffect, useMemo } from 'react'

import { useStore } from '@/data/store'
import { Button, CheckIcon, ToastIcon, useToast } from '@/ui'

import { buildPrompt, buildPromptLines } from './prompt'
import { promptScene } from './scenes'
import { ensureNonce, markCopied, useFlow } from './state'
import { Enter, StepDots, useFlowScene } from './ui'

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

/** F3 prompt (storyboard §F3): the prompt for the agent, or one npx line for the terminal. */
export function PromptStep({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const modules = useFlow((s) => s.modules)
  const noAgent = useFlow((s) => s.noAgent)
  const manual = useFlow((s) => s.emails)
  const copied = useFlow((s) => s.copied)
  const githubEmails = useStore((s) => s.github.snapshot?.emails)
  const nonce = useFlow((s) => s.nonce)
  // Normally issued when leaving F2; a direct visit (or a reload) issues it here.
  useEffect(() => {
    ensureNonce()
  }, [])
  const scene = useMemo(() => promptScene(), [])
  useFlowScene(scene)
  const toast = useToast()

  const input = useMemo(
    () => ({ modules, noAgent, nonce: nonce ?? 0, emails: [...(githubEmails ?? []), ...manual] }),
    [modules, noAgent, nonce, githubEmails, manual],
  )
  const lines = useMemo(() => buildPromptLines(input), [input])

  const copy = async () => {
    if (nonce === null) return
    if (!(await copyText(buildPrompt(input)))) return
    markCopied()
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
        <StepDots current={2} />
      </Enter>
      <Enter at={80} className="mt-4">
        <h1 className="text-2xl font-black text-cream">
          {noAgent ? flowCopy.promptTitleNoAgent.text : flowCopy.promptTitle.text}
        </h1>
      </Enter>

      <Enter at={160} className="relative mt-6">
        <div
          className="max-h-96 overflow-y-auto rounded-md border border-cream-line bg-navy-deep p-4 pr-20"
          data-prompt
          // Keyboard users must be able to scroll a long prompt.
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
        >
          {nonce !== null &&
            lines.map((line, i) => (
              <Enter key={`${i}:${line}`} at={160 + i * 50}>
                <p className="text-sm break-all whitespace-pre-wrap text-cream tabular-nums">
                  {line}
                </p>
              </Enter>
            ))}
        </div>
        <Enter at={400} className="absolute top-2 right-2">
          <Button variant="secondary" onClick={() => void copy()} data-copy>
            {flowCopy.promptCopy.text}
          </Button>
        </Enter>
      </Enter>

      <div className="flex-1" />

      <Enter at={480} className="mt-6 flex items-center gap-3">
        <Button variant="ghost" onClick={onBack}>
          {flowCopy.back.text}
        </Button>
        <div className="grid flex-1">
          <Button variant={copied ? 'primary' : 'secondary'} size="lg" onClick={onDone}>
            {flowCopy.promptDone.text}
          </Button>
        </div>
      </Enter>
    </div>
  )
}
