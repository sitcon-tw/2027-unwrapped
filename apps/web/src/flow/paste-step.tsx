import { flowCopy } from '@unwrapped/content/copy/flow'
import { AnimatePresence, m } from 'motion/react'
import { type DragEvent, useEffect, useMemo, useRef, useState } from 'react'

import { store, updateSlice } from '@/data/store'
import { duration, ease, seconds } from '@/styles/motion'
import { Button, cn, Field, FieldDescription, Textarea } from '@/ui'

import { checkPaste, errorText, type PasteStatus, readDroppedFile } from './paste'
import { pasteScene } from './scenes'
import { FlowSteps, StepBar } from './flow-steps'
import { Enter, useFlowScene } from './ui'

/** How long the nonce warning stays readable before the data page takes over. */
const NONCE_WARNING_MS = 2400

/** The four characters of the prefix that fly into the galaxy on paste (42 clue, storyboard §E-3). */
const PREFIX_GLYPHS = ['S', 'C', '4', '2'] as const

/** F4 貼上字串 (storyboard §F4): paste or drop, decoded live; every failure says how to fix it. */
export function PasteStep({ onDecoded, onBack }: { onDecoded: () => void; onBack: () => void }) {
  const [text, setText] = useState(() => store.getState().payload.raw ?? '')
  const [status, setStatus] = useState<PasteStatus>({ kind: 'empty' })
  const [dragging, setDragging] = useState(false)
  const [flyKey, setFlyKey] = useState(0)
  const seq = useRef(0)
  const decoded = useRef(onDecoded)
  useEffect(() => {
    decoded.current = onDecoded
  }, [onDecoded])
  const scene = useMemo(() => pasteScene(status.kind === 'ok'), [status.kind])
  useFlowScene(scene)

  const run = async (value: string) => {
    const id = ++seq.current
    setText(value)
    if (value.trim() === '') {
      setStatus({ kind: 'empty' })
      return
    }
    if (/SC42\./.test(value)) setFlyKey((k) => k + 1)
    setStatus({ kind: 'checking' })
    const result = await checkPaste(value, store.getState().payload.expectedNonce)
    if (id !== seq.current) return // a newer paste won
    setStatus(result)
    if (result.kind === 'ok') {
      updateSlice('payload', { raw: result.framed, payload: result.payload, error: null })
    } else if (result.kind === 'error') {
      updateSlice('payload', { raw: null, payload: null, error: result.error })
    }
  }

  // Hand over to F5 once decoded: right away, or after the nonce warning had time to be read.
  useEffect(() => {
    if (status.kind !== 'ok') return
    const wait = status.nonceMismatch ? NONCE_WARNING_MS : duration.holdBeforeAdvance
    const timer = window.setTimeout(() => decoded.current(), wait)
    return () => window.clearTimeout(timer)
  }, [status])

  const onDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragging(false)
    const content = await readDroppedFile(e.dataTransfer.files[0])
    if (content !== null) await run(content)
  }

  const line =
    status.kind === 'checking'
      ? flowCopy.pasteChecking.text
      : status.kind === 'error'
        ? errorText(status.error)
        : status.kind === 'ok' && status.nonceMismatch
          ? flowCopy.warnNonce.text
          : null

  return (
    <div className="flex flex-1 flex-col">
      <Enter at={0} className="mt-2">
        <FlowSteps variant="compact" current={3} />
      </Enter>
      <Enter at={80} className="mt-8">
        <div data-legible className="flex flex-col gap-1">
          <h1 className="text-2xl font-black text-cream">{flowCopy.pasteTitle.text}</h1>
          <p className="text-base text-cream-muted">{flowCopy.pasteNext.text}</p>
        </div>
      </Enter>

      <Enter at={160} hero className="relative mt-6">
        <div
          data-dropzone
          data-legible
          data-dragging={dragging || undefined}
          className="rounded-md data-dragging:outline-2 data-dragging:outline-celestial"
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => void onDrop(e)}
        >
          <Field invalid={status.kind === 'error'}>
            <Textarea
              aria-label={flowCopy.pasteTitle.text}
              placeholder={flowCopy.pastePlaceholder.text}
              value={text}
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              autoCorrect="off"
              onChange={(e) => void run(e.target.value)}
            />
            <FieldDescription>{flowCopy.pasteDrop.text}</FieldDescription>
          </Field>
        </div>
        <FlyingPrefix flyKey={flyKey} />
      </Enter>

      <p
        role="status"
        aria-live="polite"
        data-legible
        data-paste-status={status.kind === 'error' ? status.error : status.kind}
        className={cn(
          'mt-3 min-h-6 text-sm font-medium',
          status.kind === 'error' ? 'text-signal' : 'text-cream-muted',
        )}
      >
        <AnimatePresence mode="wait">
          {line && (
            <m.span
              key={line}
              className="inline-block"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { duration: seconds(duration.ui) } }}
              exit={{ opacity: 0, transition: { duration: seconds(duration.exitFast) } }}
            >
              {line}
            </m.span>
          )}
        </AnimatePresence>
      </p>

      <div className="flex-1" />

      {/* No primary here: a valid string moves on by itself. The empty last slot keeps 上一步 at
          its own width instead of stretching it into what looks like the main action. */}
      <StepBar at={400}>
        <Button variant="secondary" size="lg" onClick={onBack}>
          {flowCopy.back.text}
        </Button>
        <span aria-hidden="true" />
      </StepBar>
    </div>
  )
}

/** `SC42` turns into four points that rise towards the galaxy's centre and fade. */
function FlyingPrefix({ flyKey }: { flyKey: number }) {
  if (flyKey === 0) return null
  return (
    <div
      key={flyKey}
      aria-hidden="true"
      className="pointer-events-none absolute top-4 left-4 flex gap-1 text-sm font-black text-celestial"
    >
      {PREFIX_GLYPHS.map((g, i) => (
        <m.span
          key={g}
          initial={{ opacity: 1, y: 0, scale: 1 }}
          animate={{
            opacity: 0,
            y: -160 - i * 12,
            scale: 0.2,
            transition: {
              delay: seconds(i * 60),
              duration: seconds(duration.scene),
              ease: [...ease.move],
            },
          }}
        >
          {g}
        </m.span>
      ))}
    </div>
  )
}
