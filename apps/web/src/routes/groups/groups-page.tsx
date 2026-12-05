// O5 /groups 社群卡 (storyboard §O5): join with a code, or create a group; at 10 members the
// group card (K-G) replaces the progress. Both need a GitHub identity, which is a full-page
// OAuth round trip: the action and the three upload fields ride in the returnTo hash (see
// intent.ts), and after it the page stands on its own with the result.

import { flowCopy } from '@unwrapped/content/copy/flow'
import { optinCopy } from '@unwrapped/content/copy/optin'
import { buildViewModel } from '@unwrapped/model'
import { Link } from '@tanstack/react-router'
import { AnimatePresence, m } from 'motion/react'
import { useEffect, useMemo, useState } from 'react'

import { canUseGithubLogin, whenBackendReady } from '@/api/backend'
import { AuthError, reauthForIdentity } from '@/auth/github'
import { store, useStore } from '@/data/store'
import { frontendBase } from '@/data/uploads'
import { homeScene } from '@/flow/scenes'
import { Enter, FlowFrame, useFlowScene } from '@/flow/ui'
import { duration, ease, seconds, stagger } from '@/styles/motion'
import { Button, Field, FieldError, FieldLabel, Input } from '@/ui'

import { GroupCard } from './group-card'
import { createGroup, getGroup, type GroupAggregate, isNotFound, joinGroup } from './groups-api'
import {
  cleanCode,
  cleanName,
  type GroupIntent,
  intentHash,
  joinFields,
  type JoinFields,
  MAX_NAME,
  takeIntent,
} from './intent'

const c = optinCopy
/** Members a group needs before its card exists (PLAN 社群卡). */
export const GROUP_MIN = 10

type View =
  | { kind: 'form' }
  | { kind: 'working' }
  /** Joined; the card appears at 10. */
  | { kind: 'waiting'; code: string; members: number }
  /** Created without year data to join with: share the code, make your year, then join. */
  | { kind: 'created'; code: string }
  | { kind: 'card'; group: GroupAggregate }

type Problem = 'not-found' | 'failed' | null

interface Outcome {
  view: View
  problem: Problem
  /** Prefill for the form when the action could not finish. */
  code?: string
  name?: string
}

async function afterJoin(code: string, members: number): Promise<View> {
  if (members >= GROUP_MIN) {
    const group = await getGroup(code).catch(() => null)
    if (group) return { kind: 'card', group }
  }
  return { kind: 'waiting', code, members }
}

/** Run the action that came back from GitHub. */
async function runIntent(intent: GroupIntent): Promise<Outcome> {
  const prefill = intent.action === 'join' ? { code: intent.code } : { name: intent.name }
  try {
    if (intent.action === 'join') {
      const joined = await joinGroup(intent.code, intent.fields)
      return { view: await afterJoin(joined.code, joined.members), problem: null }
    }
    const created = await createGroup(intent.name, intent.fields)
    if (created.joined) {
      return {
        view: await afterJoin(created.joined.code, created.joined.members),
        problem: null,
      }
    }
    return { view: { kind: 'created', code: created.code }, problem: null }
  } catch (error) {
    // No token (a reload, or a hand-made link): just the form again, filled in.
    if (error instanceof AuthError && error.code === 'no-token') {
      return { view: { kind: 'form' }, problem: null, ...prefill }
    }
    return {
      view: { kind: 'form' },
      problem: intent.action === 'join' && isNotFound(error) ? 'not-found' : 'failed',
      ...prefill,
    }
  }
}

/**
 * The intent of this page load, run once (StrictMode runs effects twice; the hash is read and
 * scrubbed on the first call only).
 */
let pending: Promise<Outcome> | null | undefined
function intentOnce(): Promise<Outcome> | null {
  if (pending === undefined) {
    const intent = takeIntent()
    pending = intent ? runIntent(intent) : null
  }
  return pending
}

/** Test hook. */
export function resetGroupsPageForTests(): void {
  pending = undefined
}

function codeFromSearch(): string {
  return cleanCode(new URLSearchParams(globalThis.location.search).get('code') ?? '') ?? ''
}

function shareUrl(code: string): string {
  return `${frontendBase()}groups?code=${encodeURIComponent(code)}`
}

/** 10 star dots, `count` of them lit (storyboard O5: how many are still missing, without words). */
function Progress({ code, members }: { code: string; members: number }) {
  const lit = Math.min(members, GROUP_MIN)
  return (
    <div data-group-progress={members} className="flex flex-col gap-3">
      <div className="flex justify-between" aria-hidden="true">
        {Array.from({ length: GROUP_MIN }, (_, i) => (
          <m.span
            key={i}
            className={
              i < lit ? 'size-4 rounded-full bg-lavender' : 'size-4 rounded-full bg-cream-line'
            }
            initial={{ opacity: 0, scale: 0.4 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{
              duration: seconds(duration.enter),
              ease: [...ease.enter],
              delay: seconds(i * stagger.line),
            }}
          />
        ))}
      </div>
      <p className="text-2xl font-black text-cream tabular-nums">
        {c.groupProgress.text.replace('{count}', String(members))}
      </p>
      <ShareCode code={code} />
    </div>
  )
}

function ShareCode({ code }: { code: string }) {
  const share = () => {
    const url = shareUrl(code)
    if (typeof navigator.share === 'function') {
      navigator.share({ url }).catch(() => undefined)
    } else {
      navigator.clipboard?.writeText(url).catch(() => undefined)
    }
  }
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-cream-line bg-cream-wash p-4">
      <p data-group-code className="text-xl font-black tracking-wide break-all text-cream">
        {code}
      </p>
      <Button variant="secondary" onClick={share}>
        {c.groupShareCode.text}
      </Button>
    </div>
  )
}

export function GroupsPage() {
  const scene = useMemo(() => homeScene(), [])
  useFlowScene(scene)

  const payload = useStore((s) => s.payload.payload)
  const nickname = useStore((s) => s.payload.nickname)
  const github = useStore((s) => s.github.snapshot)
  const quiz = useStore((s) => s.quiz.result)
  const selections = useStore((s) => s.selections)
  const backend = useStore((s) => s.backend)
  const fields: JoinFields | null = useMemo(() => {
    const vm =
      payload || quiz ? buildViewModel(payload, github, quiz, { nickname, selections }) : null
    return joinFields(vm, payload, quiz)
  }, [payload, github, quiz, nickname, selections])

  const [view, setView] = useState<View>(() =>
    intentOnce() ? { kind: 'working' } : { kind: 'form' },
  )
  const [problem, setProblem] = useState<Problem>(null)
  const [code, setCode] = useState(codeFromSearch)
  const [name, setName] = useState('')
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const run = intentOnce()
    if (!run) return
    let live = true
    void run.then((outcome) => {
      if (!live) return
      setView(outcome.view)
      setProblem(outcome.problem)
      if (outcome.code) setCode(outcome.code)
      if (outcome.name) {
        setName(outcome.name)
        setCreating(true)
      }
    })
    return () => {
      live = false
    }
  }, [])

  const featureOff = backend.status !== 'unknown' && !backend.features.groups
  const loginReady = canUseGithubLogin(backend)
  const working = view.kind === 'working' || busy

  const login = (intent: GroupIntent) => {
    setBusy(true)
    setProblem(null)
    whenBackendReady()
      .then(() => {
        if (!canUseGithubLogin(store.getState().backend)) throw new Error('No GitHub login')
        return reauthForIdentity(`/groups${intentHash(intent)}`)
      })
      .catch(() => {
        setBusy(false)
        setProblem('failed')
      })
  }

  const join = () => {
    const clean = cleanCode(code)
    if (!clean) {
      setProblem('not-found')
      return
    }
    if (fields) {
      login({ action: 'join', code: clean, fields })
      return
    }
    // Nothing to join with: only look the group up (its card exists from 10 members).
    setBusy(true)
    setProblem(null)
    getGroup(clean).then(
      (group) => {
        setBusy(false)
        if (group) setView({ kind: 'card', group })
        else setProblem('not-found')
      },
      () => {
        setBusy(false)
        setProblem('failed')
      },
    )
  }

  const create = () => {
    const clean = cleanName(name)
    if (!clean) return
    login({ action: 'create', name: clean, fields })
  }

  const result =
    view.kind === 'waiting' ? (
      <Progress code={view.code} members={view.members} />
    ) : view.kind === 'created' ? (
      <ShareCode code={view.code} />
    ) : view.kind === 'card' ? (
      <GroupCard group={view.group} />
    ) : null

  return (
    <FlowFrame route="groups">
      <Enter at={0} className="mt-4">
        <h1 className="text-3xl font-black text-cream">{c.groupsTitle.text}</h1>
      </Enter>
      <Enter at={80} className="mt-2">
        <p className="text-base text-cream-muted">{c.groupsWhy.text}</p>
      </Enter>

      <AnimatePresence mode="popLayout">
        {result && (
          <m.section
            key={view.kind}
            data-group-view={view.kind}
            className="mt-8"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: seconds(duration.enter), ease: [...ease.enter] }}
          >
            {result}
          </m.section>
        )}
      </AnimatePresence>

      {(!fields || featureOff) && view.kind !== 'card' && (
        <Enter at={160} className="mt-6">
          <Link
            to="/"
            className="inline-flex min-h-11 items-center font-bold text-celestial underline underline-offset-4 focus-ring"
          >
            {flowCopy.homeStart.text}
          </Link>
        </Enter>
      )}

      {!featureOff && view.kind !== 'waiting' && view.kind !== 'card' && (
        <div className="mt-8 flex flex-col gap-8" data-group-forms>
          <Enter at={200} as="section" className="flex flex-col gap-3">
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault()
                join()
              }}
            >
              <Field invalid={problem === 'not-found'}>
                <FieldLabel>{c.groupCodeLabel.text}</FieldLabel>
                <Input
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="orbit-lavender-42"
                  value={code}
                  onValueChange={(v) => {
                    setCode(v)
                    setProblem(null)
                  }}
                />
                {problem === 'not-found' && <FieldError match>{c.groupNotFound.text}</FieldError>}
              </Field>
              {fields && (
                <p className="text-sm text-cream-muted">
                  {c.uploads.text.replace('{fields}', c.groupFields.text)}
                  {' · '}
                  {c.keepUntilEvent.text}
                </p>
              )}
              {fields && <p className="text-sm text-cream-muted">{c.groupNeedLogin.text}</p>}
              <Button
                type="submit"
                variant="accent"
                disabled={working || code.trim() === '' || (fields !== null && !loginReady)}
              >
                {c.groupJoin.text}
              </Button>
            </form>
          </Enter>

          <Enter at={280} as="section" className="flex flex-col gap-3">
            {!creating ? (
              <Button variant="secondary" onClick={() => setCreating(true)} disabled={working}>
                {c.groupCreate.text}
              </Button>
            ) : (
              <form
                className="flex flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault()
                  create()
                }}
              >
                <Field>
                  <FieldLabel>{c.groupNameLabel.text}</FieldLabel>
                  <Input
                    autoComplete="off"
                    maxLength={MAX_NAME * 2}
                    value={name}
                    onValueChange={(v) => setName(v)}
                  />
                </Field>
                <p className="text-sm text-cream-muted">{c.groupNeedLogin.text}</p>
                <Button
                  type="submit"
                  variant="accent"
                  disabled={working || !cleanName(name) || !loginReady}
                >
                  {c.groupCreate.text}
                </Button>
              </form>
            )}
          </Enter>

          {problem === 'failed' && (
            <p role="alert" data-group-failed className="text-sm font-medium text-signal">
              {c.groupFailed.text}
            </p>
          )}
        </div>
      )}
    </FlowFrame>
  )
}
