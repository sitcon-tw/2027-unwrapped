import { flowCopy } from '@unwrapped/content/copy/flow'
import { webaiCopy } from '@unwrapped/content/copy/webai'
import { type DragEvent, useEffect, useMemo, useRef, useState } from 'react'

import { updateSlice, useStore } from '@/data/store'
import { Button, cn, Tabs, TabsList, TabsPanel, TabsTab } from '@/ui'
import type { ExportError, ExportProgress, ExportResult } from '@/webai/export'

import { BrowserOnlyNote } from './browser-only-note'
import { StepBar } from './flow-steps'
import { OrbitLoader } from './orbit-loader'
import { promptScene } from './scenes'
import { Enter, useFlowScene } from './ui'

type Source = 'chatgpt' | 'claude-ai'

const STEPS: Record<Source, string[]> = {
  chatgpt: [
    webaiCopy.exportChatgptStep1.text,
    webaiCopy.exportChatgptStep2.text,
    webaiCopy.exportChatgptStep3.text,
  ],
  'claude-ai': [
    webaiCopy.exportClaudeStep1.text,
    webaiCopy.exportClaudeStep2.text,
    webaiCopy.exportClaudeStep3.text,
  ],
}

const SOURCE_NAME: Record<Source, string> = {
  chatgpt: webaiCopy.exportChatgpt.text,
  'claude-ai': webaiCopy.exportClaude.text,
}

const ERROR_TEXT: Record<ExportError, string> = {
  'not-an-export': webaiCopy.exportErrNotExport.text,
  'too-large': webaiCopy.exportErrTooLarge.text,
  'no-messages-in-year': webaiCopy.exportErrNoMessages.text,
  unreadable: webaiCopy.exportErrUnreadable.text,
}

type Status =
  | { kind: 'idle' }
  | { kind: 'reading'; progress: ExportProgress | null }
  | { kind: 'error'; error: ExportError }

const dayFormat = new Intl.DateTimeFormat('zh-TW', { month: 'numeric', day: 'numeric' })
const thousands = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 0 })

/**
 * The export path: how to get the export from ChatGPT or Claude, then the file. It is read in a
 * worker in this page; only counts come out of it (webai/export), and the summary of what they
 * are is shown before going on. Exports take a while to arrive by email, so the memory path is
 * offered as a way to go on meanwhile.
 */
export function ExportStep({
  onBack,
  onNext,
  onUseMemory,
}: {
  onBack: () => void
  onNext: () => void
  onUseMemory: () => void
}) {
  const summary = useStore((s) => s.webai.exportSummary)
  const [source, setSource] = useState<Source>('chatgpt')
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const [dragging, setDragging] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const abort = useRef<AbortController | null>(null)
  const scene = useMemo(() => promptScene(), [])
  useFlowScene(scene)
  useEffect(() => () => abort.current?.abort(), [])

  const read = async (file: File | undefined) => {
    if (!file) return
    abort.current?.abort()
    const ctrl = new AbortController()
    abort.current = ctrl
    setStatus({ kind: 'reading', progress: null })
    updateSlice('webai', { exportPayload: null, exportSummary: null })
    let result: ExportResult
    try {
      const { readExport } = await import('@/webai/export')
      result = await readExport(file, {
        signal: ctrl.signal,
        onProgress: (progress) => {
          if (!ctrl.signal.aborted) setStatus({ kind: 'reading', progress })
        },
      })
    } catch {
      // Aborted (another file, or the step left): nothing to say. A chunk that failed to load:
      // the same as a file it could not read.
      if (!ctrl.signal.aborted) setStatus({ kind: 'error', error: 'unreadable' })
      return
    }
    if (ctrl.signal.aborted) return
    if (result.kind === 'error') {
      setStatus({ kind: 'error', error: result.reason })
      return
    }
    updateSlice('webai', {
      exportPayload: result.payload,
      exportSummary: {
        source: result.source,
        conversations: result.conversations,
        messages: result.messages,
        first: result.range.first,
        last: result.range.last,
      },
    })
    setStatus({ kind: 'idle' })
  }

  const onDrop = (e: DragEvent<HTMLButtonElement>) => {
    e.preventDefault()
    setDragging(false)
    void read(e.dataTransfer.files[0])
  }

  const reading = status.kind === 'reading'
  return (
    <div className="flex flex-1 flex-col">
      <Enter at={80} className="mt-8">
        <h1 data-legible className="text-2xl font-black text-cream">
          {webaiCopy.exportTitle.text}
        </h1>
      </Enter>

      <Enter at={160} className="mt-4">
        <Tabs value={source} onValueChange={(v) => setSource(v as Source)} data-legible>
          <TabsList aria-label={webaiCopy.exportPick.text}>
            <TabsTab value="chatgpt">{SOURCE_NAME.chatgpt}</TabsTab>
            <TabsTab value="claude-ai">{SOURCE_NAME['claude-ai']}</TabsTab>
          </TabsList>
          {(['chatgpt', 'claude-ai'] as const).map((s) => (
            <TabsPanel key={s} value={s}>
              <ol className="mt-4 flex list-decimal flex-col gap-2 pl-5 text-base text-pretty text-cream">
                {STEPS[s].map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ol>
              <p className="mt-3 text-sm text-cream-muted">{webaiCopy.exportWait.text}</p>
            </TabsPanel>
          ))}
        </Tabs>
      </Enter>

      <Enter at={240} className="mt-6">
        <input
          ref={input}
          type="file"
          accept=".zip,.json,application/zip,application/json"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            void read(e.target.files?.[0])
            e.target.value = ''
          }}
        />
        <button
          type="button"
          data-export-drop
          data-legible
          data-dragging={dragging || undefined}
          disabled={reading}
          onClick={() => input.current?.click()}
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn(
            'flex min-h-32 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed bg-surface p-6 text-center focus-ring motion-state',
            dragging ? 'border-celestial' : 'border-hairline hover:border-cream-muted',
          )}
        >
          {reading ? (
            <span className="flex items-center gap-2 text-base font-bold text-cream">
              <OrbitLoader size="sm" />
              {status.progress?.phase === 'counting'
                ? webaiCopy.exportCounting.text
                : webaiCopy.exportReading.text}
            </span>
          ) : (
            <>
              <span className="text-base font-bold text-cream">
                {summary ? webaiCopy.exportAnother.text : webaiCopy.exportDrop.text}
              </span>
              <span className="text-xs text-cream-muted">{webaiCopy.exportDropHint.text}</span>
            </>
          )}
        </button>
      </Enter>

      <p
        role="status"
        aria-live="polite"
        data-legible
        data-export-status={status.kind === 'error' ? status.error : summary ? 'ok' : status.kind}
        className={cn(
          'mt-3 min-h-6 text-sm font-medium text-pretty',
          status.kind === 'error' ? 'text-signal' : 'text-cream',
        )}
      >
        {status.kind === 'error'
          ? ERROR_TEXT[status.error]
          : summary && !reading
            ? webaiCopy.exportSummary.text
                .replace('{source}', SOURCE_NAME[summary.source])
                .replace('{conversations}', thousands.format(summary.conversations))
                .replace('{messages}', thousands.format(summary.messages))
            : ''}
        {summary && !reading && status.kind !== 'error' && (
          <span className="block text-cream-muted">
            {webaiCopy.exportRange.text
              .replace('{from}', dayFormat.format(summary.first * 1000))
              .replace('{to}', dayFormat.format(summary.last * 1000))}
          </span>
        )}
      </p>

      {!summary && (
        <Enter at={320} className="mt-2">
          <Button variant="ghost" onClick={onUseMemory} data-export-use-memory>
            {webaiCopy.exportUseMemory.text}
          </Button>
        </Enter>
      )}

      <div className="flex-1" />

      <StepBar at={400} note={<BrowserOnlyNote />}>
        <Button variant="secondary" size="lg" onClick={onBack}>
          {flowCopy.back.text}
        </Button>
        <Button variant="accent" size="lg" disabled={!summary || reading} onClick={onNext}>
          {flowCopy.next.text}
        </Button>
      </StepBar>
    </div>
  )
}
