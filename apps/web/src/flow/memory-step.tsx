import { Radio } from '@base-ui/react/radio'
import { RadioGroup } from '@base-ui/react/radio-group'
import { flowCopy } from '@unwrapped/content/copy/flow'
import { memoryCopy } from '@unwrapped/content/copy/memory'
import { webaiCopy } from '@unwrapped/content/copy/webai'
import {
  MEMORY_AXES,
  type MemoryParseError,
  type MemoryReport,
  memoryStoryCount,
  parseMemoryReport,
  type PeakSlot,
} from '@unwrapped/model'
import { Collapsible as CollapsiblePrimitive } from '@base-ui/react/collapsible'
import { type ReactNode, useId, useMemo, useState } from 'react'

import { store, updateSlice, useStore } from '@/data/store'
import { Button, CheckIcon, cn, CollapsiblePanel, Field, Textarea, ToastIcon, useToast } from '@/ui'

import { BrowserOnlyNote } from './browser-only-note'
import { copyText } from './clipboard'
import { ClipboardIcon, ChatIcon, HourglassIcon } from './flow-icons'
import { StepBar } from './flow-steps'
import { buildMemoryPrompt, memoryPlaceholders } from './memory-prompt'
import { memoryScene } from './scenes'
import { scopeStore, setWebAi, useScope, WEB_AIS, type WebAiId } from './scope'
import { looksLikeSecret } from './secrets'
import { DisclosureToggle } from './disclosure-toggle'
import { Enter, useFlowScene } from './ui'

/** The narrator's name per pick; `other` lets the AI name itself. */
export const WEB_AI_NAME: Record<WebAiId, string> = {
  chatgpt: webaiCopy.memoryChatgpt.text,
  claude: webaiCopy.memoryClaude.text,
  gemini: webaiCopy.memoryGemini.text,
  other: webaiCopy.memoryOther.text,
}

const HINT: Record<WebAiId | 'none', string> = {
  none: webaiCopy.memoryHintOther.text,
  chatgpt: webaiCopy.memoryHintChatgpt.text,
  claude: webaiCopy.memoryHintClaude.text,
  gemini: webaiCopy.memoryHintGemini.text,
  other: webaiCopy.memoryHintOther.text,
}

/** One chip per web AI, as F3's agent picker (a radio group). */
function WebAiPicker({
  value,
  onChange,
  labelledBy,
}: {
  value: WebAiId | null
  onChange: (ai: WebAiId) => void
  labelledBy: string
}) {
  return (
    <RadioGroup
      aria-labelledby={labelledBy}
      value={value}
      onValueChange={(next) => {
        if ((WEB_AIS as readonly unknown[]).includes(next)) onChange(next as WebAiId)
      }}
      data-web-ai-picker
      className="-m-1 flex flex-wrap gap-2 p-1"
    >
      {WEB_AIS.map((ai) => (
        <Radio.Root
          key={ai}
          value={ai}
          data-web-ai={ai}
          data-legible
          className="group flex min-h-11 shrink-0 motion-press cursor-pointer items-center rounded-full border border-hairline bg-surface px-4 focus-ring motion-state hover:border-cream-muted data-checked:border-celestial data-checked:bg-celestial-wash"
        >
          <span className="text-sm font-bold whitespace-nowrap text-cream-muted group-data-checked:text-cream">
            {WEB_AI_NAME[ai]}
          </span>
        </Radio.Root>
      ))}
    </RadioGroup>
  )
}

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

/**
 * The memory path, first step: open the web AI, paste the prompt, copy its answer. The prompt
 * is the same for every AI; the pick only names the narrator and tailors the one hint that
 * matters (its memory setting must be on, or it remembers nothing).
 */
export function MemoryPromptStep({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const ai = useScope((s) => s.webAi)
  // After the coding agent's part the same copy-and-paste comes again: say why.
  const afterAgent = useScope((s) => s.scopes.local)
  const prompt = useMemo(() => buildMemoryPrompt(), [])
  const [copied, setCopied] = useState(false)
  const pickId = useId()
  const toast = useToast()
  const scene = useMemo(() => memoryScene(), [])
  useFlowScene(scene)

  const copy = async () => {
    if (!(await copyText(prompt))) return
    setCopied(true)
    toast.add({
      title: flowCopy.promptCopied.text,
      description: (
        <ToastIcon>
          <CheckIcon />
        </ToastIcon>
      ),
    })
  }

  const named = ai !== null && ai !== 'other'
  return (
    <div className="flex flex-1 flex-col">
      <Enter at={80} className="mt-8">
        <div data-legible className="flex flex-col gap-2">
          <h1 className="text-2xl font-black text-pretty text-cream">
            {webaiCopy.memoryTitle.text}
          </h1>
          {afterAgent && (
            <p data-memory-lead className="text-sm font-medium text-pretty text-cream-muted">
              {webaiCopy.memoryLead.text}
            </p>
          )}
        </div>
      </Enter>
      <Enter at={160} className="mt-4 flex flex-col gap-2">
        <p id={pickId} className="sr-only">
          {webaiCopy.memoryPick.text}
        </p>
        <WebAiPicker value={ai} onChange={setWebAi} labelledBy={pickId} />
      </Enter>
      <Enter at={240} className="mt-8">
        <ol className="flex flex-col gap-5" data-memory-steps={ai ?? 'none'}>
          <StepItem icon={<ChatIcon />}>
            <p>
              {named
                ? webaiCopy.memoryOpen.text.replace('{ai}', WEB_AI_NAME[ai])
                : webaiCopy.memoryOpenYours.text}
            </p>
            <p className="text-sm font-medium text-pretty text-celestial" data-memory-hint>
              {HINT[ai ?? 'none']}
            </p>
          </StepItem>
          <StepItem icon={<ClipboardIcon />}>
            <p>{webaiCopy.memoryPaste.text}</p>
            <button
              type="button"
              onClick={() => void copy()}
              data-copy-memory
              data-copied={copied || undefined}
              className="flex min-h-16 w-full motion-press cursor-pointer items-center justify-center gap-3 rounded-lg border-2 border-orbit bg-surface px-5 text-lg font-bold text-cream focus-ring motion-state hover:border-celestial data-copied:border-celestial [&_svg]:size-6 [&_svg]:text-celestial"
            >
              {copied ? <CheckIcon /> : <ClipboardIcon />}
              {webaiCopy.memoryCopy.text}
            </button>
            <MemoryPromptPreview prompt={prompt} />
          </StepItem>
          <StepItem icon={<HourglassIcon />} last>
            <p>{webaiCopy.memoryWait.text}</p>
          </StepItem>
        </ol>
      </Enter>

      <div className="flex-1" />

      <StepBar at={400} note={<BrowserOnlyNote />}>
        <Button variant="secondary" size="lg" onClick={onBack}>
          {flowCopy.back.text}
        </Button>
        <Button variant="accent" size="lg" onClick={onDone}>
          {webaiCopy.memoryDone.text}
        </Button>
      </StepBar>
    </div>
  )
}

const ERROR_TEXT: Record<MemoryParseError, string> = {
  'not-found': webaiCopy.memoryErrNotFound.text,
  'not-json': webaiCopy.memoryErrNotJson.text,
  empty: webaiCopy.memoryErrEmpty.text,
}

/** Read a pasted answer with the picked narrator, the template's placeholders and the key check. */
export function readMemoryAnswer(text: string) {
  const ai = scopeStore.getState().webAi
  return parseMemoryReport(text, {
    aiName: ai && ai !== 'other' ? WEB_AI_NAME[ai] : null,
    fallbackName: 'AI',
    isSecret: looksLikeSecret,
    placeholders: memoryPlaceholders(),
  })
}

/**
 * The memory path, second step: paste the answer back. It is read at once, in the page; what
 * it holds is listed in full before going on (the same promise as the string's F5: this is all
 * of it), and a field that could not be used is counted, not hidden.
 */
export function MemoryPasteStep({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  const memory = useStore((s) => s.webai.memory)
  const [text, setText] = useState('')
  const [error, setError] = useState<MemoryParseError | null>(null)
  const [dropped, setDropped] = useState(0)
  const scene = useMemo(() => memoryScene(memory !== null), [memory])
  useFlowScene(scene)

  const read = (value: string) => {
    setText(value)
    if (value.trim() === '') {
      setError(null)
      return
    }
    const r = readMemoryAnswer(value)
    if (r.ok) {
      setError(null)
      setDropped(r.dropped)
      updateSlice('webai', { memory: r.report })
    } else {
      setError(r.error)
      if (store.getState().webai.memory) updateSlice('webai', { memory: null })
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      <Enter at={80} className="mt-8">
        <div data-legible className="flex flex-col gap-1">
          <h1 className="text-2xl font-black text-cream">{webaiCopy.memoryPasteTitle.text}</h1>
        </div>
      </Enter>
      <Enter at={160} className="mt-6">
        <Field invalid={error !== null} data-legible>
          <Textarea
            aria-label={webaiCopy.memoryPasteTitle.text}
            placeholder={webaiCopy.memoryPastePlaceholder.text}
            value={text}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            onChange={(e) => read(e.target.value)}
            data-memory-paste
          />
        </Field>
      </Enter>
      <p
        role="status"
        aria-live="polite"
        data-legible
        data-memory-status={error ?? (memory ? 'ok' : 'empty')}
        className={cn(
          'mt-3 min-h-6 text-sm font-medium',
          error ? 'text-signal' : 'text-cream-muted',
        )}
      >
        {error
          ? ERROR_TEXT[error]
          : memory && dropped > 0
            ? webaiCopy.memoryDropped.text.replace('{count}', String(dropped))
            : ''}
      </p>

      {memory && !error && <MemoryPreview report={memory} />}

      <div className="flex-1" />

      <StepBar at={400} note={<BrowserOnlyNote />}>
        <Button variant="secondary" size="lg" onClick={onBack}>
          {flowCopy.back.text}
        </Button>
        <Button variant="accent" size="lg" disabled={!memory || error !== null} onClick={onNext}>
          {webaiCopy.memoryNext.text}
        </Button>
      </StepBar>
    </div>
  )
}

/** The ritual's time of day, as the stories name it. */
const SLOT_TEXT: Record<PeakSlot, string> = {
  dawn: memoryCopy.peakDawn.text,
  morning: memoryCopy.peakMorning.text,
  noon: memoryCopy.peakNoon.text,
  afternoon: memoryCopy.peakAfternoon.text,
  evening: memoryCopy.peakEvening.text,
  'late-night': memoryCopy.peakLateNight.text,
}

const joined = (...parts: (string | null | undefined)[]) =>
  parts.filter((p): p is string => typeof p === 'string' && p.length > 0).join(' · ')

/**
 * Everything the answer holds, as text, one group per story in the order they play (verdicts,
 * for act 3, before the last): what the stories will show. Untrusted: text nodes only.
 */
export function memoryPreviewGroups(report: MemoryReport): string[][] {
  const { portrait, ritual, moments, blindspot, arc, groupChat, persona, closing } = report
  const axes = persona?.axes
  const groups: (string | null | undefined)[][] = [
    portrait ? [portrait.title, portrait.line, joined(...portrait.tags)] : [],
    report.topics.map((t) =>
      joined(
        t.name,
        t.share === null
          ? null
          : memoryCopy.topicsShare.text.replace('{share}', () => String(t.share)),
        t.detail,
      ),
    ),
    ritual
      ? [
          joined(ritual.slot ? SLOT_TEXT[ritual.slot] : null, ritual.hourHint, ritual.scene),
          joined(ritual.catchphrase, ritual.catchphraseNote),
        ]
      : [],
    moments
      ? [
          moments.dumbest && joined(moments.dumbest.question, moments.dumbest.comment),
          moments.harshest &&
            joined(moments.harshest.context, moments.harshest.quote, moments.harshest.comment),
        ]
      : [],
    blindspot
      ? [
          joined(memoryCopy.blindspotSurfaceLabel.text, blindspot.surface),
          joined(memoryCopy.blindspotUnderneathLabel.text, blindspot.underneath),
          blindspot.analysis,
          blindspot.secretLine,
        ]
      : [],
    arc
      ? [
          joined(memoryCopy.arcEarlyLabel.text, arc.before),
          arc.turningPoint,
          joined(memoryCopy.arcLateLabel.text, arc.after),
          arc.applause,
        ]
      : [],
    groupChat
      ? [
          groupChat.name,
          ...groupChat.messages.map((m) =>
            // One pass with a function: AI text may hold `$&` or `{text}` of its own.
            memoryCopy.chatLine.text.replace(/\{(from|text)\}/g, (_, k) =>
              k === 'from' ? m.from : m.text,
            ),
          ),
        ]
      : [],
    persona
      ? [
          joined(persona.code, persona.why),
          ...(axes
            ? MEMORY_AXES.map((k, i) =>
                joined(`${persona.code[i]} ${axes[k].score}`, axes[k].evidence),
              )
            : []),
        ]
      : [],
    report.verdicts,
    closing ? [closing.letter, closing.unasked] : [],
  ]
  return groups
    .map((g) => g.filter((x): x is string => typeof x === 'string' && x.length > 0))
    .filter((g) => g.length > 0)
}

function MemoryPreview({ report }: { report: MemoryReport }) {
  const groups = memoryPreviewGroups(report)
  return (
    <section data-legible data-memory-preview className="mt-4 flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3 border-b border-cream-line pb-1">
        <h2 className="text-lg font-bold text-cream">{webaiCopy.memoryPreviewTitle.text}</h2>
        <span className="text-sm text-cream-muted">
          {webaiCopy.memoryPreviewStories.text.replace('{count}', String(memoryStoryCount(report)))}
        </span>
      </div>
      <ul className="flex flex-col gap-4 text-sm text-cream">
        {groups.map((lines, i) => (
          <li key={i} className="flex flex-col gap-1">
            {lines.map((line, j) => (
              <p key={j} className={cn('text-pretty', j > 0 && 'text-cream-muted')}>
                {line}
              </p>
            ))}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** The message one tap away, folded, with the same control as F3's prompt preview. */
function MemoryPromptPreview({ prompt }: { prompt: string }) {
  const [open, setOpen] = useState(false)
  return (
    <CollapsiblePrimitive.Root open={open} onOpenChange={setOpen} className="flex flex-col gap-3">
      <div data-legible>
        <DisclosureToggle open={open} data-show-prompt>
          {webaiCopy.memoryShow.text}
        </DisclosureToggle>
      </div>
      <CollapsiblePanel keepMounted>
        <pre
          data-memory-prompt
          data-legible
          className="max-h-80 overflow-auto rounded-md border border-hairline bg-surface p-4 text-xs whitespace-pre-wrap text-cream"
        >
          {prompt}
        </pre>
      </CollapsiblePanel>
    </CollapsiblePrimitive.Root>
  )
}
