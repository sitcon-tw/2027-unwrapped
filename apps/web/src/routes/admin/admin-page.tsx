// O6 /admin/questions (storyboard §O6), for staff: one pending question at a time, A approves,
// R rejects. The admin token lives in this component's state only (memory): a reload asks
// for it again.

import { optinCopy } from '@unwrapped/content/copy/optin'
import { AnimatePresence, m } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { homeScene } from '@/flow/scenes'
import { Enter, FlowFrame, useFlowScene } from '@/flow/ui'
import { duration, ease, offset, seconds } from '@/styles/motion'
import { Button, Field, FieldError, FieldLabel, Input } from '@/ui'

import { failureOf, listPending, moderate, type PendingQuestion } from './moderation'

const c = optinCopy
/** Fetch the next page when this few are left locally. */
const REFILL_AT = 5

function TokenForm({
  wrong,
  busy,
  onEnter,
}: {
  wrong: boolean
  busy: boolean
  onEnter: (token: string) => void
}) {
  const [value, setValue] = useState('')
  return (
    <Enter at={0} className="mt-8">
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (value.trim()) onEnter(value.trim())
        }}
      >
        <Field invalid={wrong}>
          <FieldLabel>{c.adminTokenLabel.text}</FieldLabel>
          <Input
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={value}
            onValueChange={(v) => setValue(v)}
          />
          {wrong && <FieldError match>{c.adminWrongToken.text}</FieldError>}
        </Field>
        <Button type="submit" variant="accent" disabled={busy || value.trim() === ''}>
          {c.adminEnter.text}
        </Button>
      </form>
    </Enter>
  )
}

export function AdminPage() {
  const scene = useMemo(() => homeScene(), [])
  useFlowScene(scene)
  const [token, setToken] = useState<string | null>(null)
  const [wrong, setWrong] = useState(false)
  const [busy, setBusy] = useState(false)
  const [items, setItems] = useState<PendingQuestion[]>([])
  const [total, setTotal] = useState(0)
  /** Ids decided in this session: a refill never shows them again. */
  const decided = useRef(new Set<string>())

  const load = useCallback(async (t: string) => {
    const page = await listPending(t)
    setTotal(page.total)
    setItems((prev) => {
      const known = new Set(prev.map((q) => q.id))
      const fresh = page.items.filter((q) => !known.has(q.id) && !decided.current.has(q.id))
      return [...prev, ...fresh]
    })
  }, [])

  const enter = (t: string) => {
    setBusy(true)
    setWrong(false)
    load(t).then(
      () => {
        setToken(t)
        setBusy(false)
      },
      (error: unknown) => {
        setWrong(failureOf(error) === 'token')
        setBusy(false)
      },
    )
  }

  const current = items[0] ?? null

  const decide = useCallback(
    (decision: 'approve' | 'reject') => {
      if (!token || !current) return
      decided.current.add(current.id)
      setItems((prev) => prev.filter((q) => q.id !== current.id))
      setTotal((n) => Math.max(0, n - 1))
      // Refill when the local list runs low and the server has more.
      const left = items.length - 1
      if (left <= REFILL_AT && total - 1 > left) load(token).catch(() => undefined)
      moderate(token, current.id, decision).catch((error: unknown) => {
        decided.current.delete(current.id)
        if (failureOf(error) === 'token') {
          // The token stopped working: back to the token field, nothing kept.
          setToken(null)
          setItems([])
          setWrong(true)
          return
        }
        setItems((prev) => [current, ...prev.filter((q) => q.id !== current.id)])
        setTotal((n) => n + 1)
      })
    },
    [token, current, items.length, total, load],
  )

  // Keyboard: A approves, R rejects (not while typing, not with modifiers).
  useEffect(() => {
    if (!token) return
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target?.closest('input, textarea, [contenteditable="true"]')) return
      const key = e.key.toLowerCase()
      if (key === 'a') decide('approve')
      else if (key === 'r') decide('reject')
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [token, decide])

  return (
    <FlowFrame route="admin">
      {!token ? (
        <TokenForm wrong={wrong} busy={busy} onEnter={enter} />
      ) : (
        <div className="mt-4 flex flex-1 flex-col gap-6">
          <p
            role="status"
            data-admin-pending={total}
            className="text-sm font-bold text-cream-muted tabular-nums"
          >
            {c.adminPending.text.replace('{count}', String(total))}
          </p>
          <div className="flex flex-1 flex-col justify-center">
            <AnimatePresence mode="popLayout" initial={false}>
              {current ? (
                <m.blockquote
                  key={current.id}
                  data-admin-question={current.id}
                  className="rounded-xl border border-cream-line bg-cream-wash p-6 text-2xl font-bold break-words text-cream"
                  initial={{ opacity: 0, y: offset.enterY }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    transition: { duration: seconds(duration.enter), ease: [...ease.enter] },
                  }}
                  exit={{
                    opacity: 0,
                    transition: { duration: seconds(duration.exitFast), ease: [...ease.exit] },
                  }}
                >
                  {current.text}
                </m.blockquote>
              ) : (
                <m.p
                  key="empty"
                  data-admin-empty
                  className="text-center text-lg text-cream-muted"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, transition: { duration: seconds(duration.crossfade) } }}
                >
                  {c.adminEmpty.text}
                </m.p>
              )}
            </AnimatePresence>
          </div>
          {current && (
            <div className="grid grid-cols-2 gap-3">
              <Button variant="ghost" size="lg" onClick={() => decide('reject')}>
                {c.adminReject.text}
              </Button>
              <Button variant="accent" size="lg" onClick={() => decide('approve')}>
                {c.adminApprove.text}
              </Button>
            </div>
          )}
        </div>
      )}
    </FlowFrame>
  )
}
