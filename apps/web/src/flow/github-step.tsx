import { Input as InputPrimitive } from '@base-ui/react/input'
import { flowCopy } from '@unwrapped/content/copy/flow'
import type { GitHubSnapshot } from '@unwrapped/model'
import { animate, m, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'

import { canUseGithubLogin } from '@/api/backend'
import { revokeAndForget, startGitHubLogin } from '@/auth/github'
import { updateSlice, useStore } from '@/data/store'
import { countUpTransition } from '@/styles/motion'
import { Button, Field } from '@/ui'

import { StepBar } from './flow-steps'
import { OrbitLoader } from './orbit-loader'
import {
  canContinue,
  identityStore,
  type LookupStatus,
  setLogin,
  startPublicCommits,
  useConfirmed,
  useIdentity,
  useLoginLookup,
} from './identity'
import { modulesScene } from './scenes'
import { useFlow } from './state'
import { TradeoffSheet } from './tradeoff-sheet'
import { Enter, useFlowScene } from './ui'

const thousands = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 0 })

/** The one line under the field for each lookup state (null: nothing to say). */
const STATUS_LINE: Partial<Record<LookupStatus, { text: string; tone: 'quiet' | 'alert' }>> = {
  checking: { text: flowCopy.githubChecking.text, tone: 'quiet' },
  invalid: { text: flowCopy.githubInvalid.text, tone: 'alert' },
  'not-found': { text: flowCopy.githubNotFound.text, tone: 'alert' },
}

/**
 * The GitHub part (storyboard §F2): sign in, or, right under it, type a login to use public
 * data only. Back from OAuth, a card confirms who it is. The public path is a second-best
 * choice, so going on with it opens the trade-off sheet first; once chosen, the backend reads
 * the login's public commits (act 1 needs them) and the step goes on when that is done.
 * Without sign-in on this backend the typed login is the only way, with no sheet.
 */
export function GithubStep({ onBack, onNext }: { onBack: () => void; onNext: () => void }) {
  const backend = useStore((s) => s.backend)
  const via = useStore((s) => s.github.via)
  const confirmed = useConfirmed()
  const canLogin = canUseGithubLogin(backend)
  const typedReady = useIdentity(canContinue)
  const signedIn = confirmed !== null && via === 'oauth'
  const ready = signedIn || typedReady
  const [sheet, setSheet] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const modules = useFlow((s) => s.modules)
  const scene = useMemo(() => modulesScene(modules), [modules])
  useFlowScene(scene)
  useLoginLookup()
  const titleId = useId()

  // Back from the OAuth sign-in: the snapshot names the login.
  const oauthLogin = useStore((s) => s.github.snapshot?.login)
  useEffect(() => {
    if (oauthLogin && identityStore.getState().login === '') setLogin(oauthLogin)
  }, [oauthLogin])

  // The public path goes on once its commits are read. When they could not be, it says so and
  // stays: the next press goes on without them (act 1 then falls back to local git, if any).
  const login = useIdentity((s) => s.login)
  const [failedFor, setFailedFor] = useState<string | null>(null)
  const failed = failedFor !== null && failedFor === login
  const stopWaiting = useRef<(() => void) | null>(null)
  useEffect(() => () => stopWaiting.current?.(), [])

  const goPublic = () => {
    setSheet(false)
    // A login GitHub could not confirm (lookup busy or off) has no commits to read.
    if (!confirmed) {
      onNext()
      return
    }
    stopWaiting.current?.()
    setWaiting(true)
    let done = false
    /** Called on every store change, and once more when the read returns (`final`). */
    const settle = (final: boolean) => {
      const now = identityStore.getState().commits
      const over = now === 'ready' || now === 'failed' || (final && now !== 'reading')
      if (done || !over) return
      done = true
      unsubscribe()
      stopWaiting.current = null
      setWaiting(false)
      if (now === 'ready') onNext()
      else setFailedFor(identityStore.getState().login)
    }
    // A read already under way (started earlier) settles later: follow the store.
    const unsubscribe = identityStore.subscribe(() => settle(false))
    stopWaiting.current = unsubscribe
    void startPublicCommits().then(() => settle(true))
  }

  const submit = () => {
    if (!ready || waiting) return
    // Signed in, or the public read already failed and said so: go on.
    if (signedIn || failed) onNext()
    else if (canLogin) setSheet(true)
    else goPublic()
  }

  return (
    <div className="flex flex-1 flex-col">
      <Enter at={80} className="mt-8">
        <h1 id={titleId} data-legible className="text-2xl font-black text-cream">
          {flowCopy.githubTitle.text}
        </h1>
      </Enter>
      <Enter at={160} className="mt-4 flex flex-col gap-6">
        {signedIn ? (
          <ConfirmCard snapshot={confirmed} onNotYou={signOut} />
        ) : (
          <>
            {canLogin && <SignIn />}
            {canLogin && <OrLine />}
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault()
                submit()
              }}
            >
              <LoginField labelledBy={titleId} publicLabel={canLogin} />
            </form>
          </>
        )}
      </Enter>

      <div className="flex-1" />

      <TradeoffSheet
        kind="github-public"
        open={sheet}
        // 改用登入: the better path is one tap away, not back on the page to find.
        onClose={() => setSheet(false)}
        onCancel={() => {
          setSheet(false)
          void startGitHubLogin({ returnTo: '/start?step=github' }).catch(() => undefined)
        }}
        onConfirm={goPublic}
      />

      <StepBar at={400} aside={waiting ? <CommitsLine /> : failed ? <CommitsFailed /> : undefined}>
        <Button variant="secondary" size="lg" onClick={onBack}>
          {flowCopy.back.text}
        </Button>
        <Button variant="accent" size="lg" disabled={!ready || waiting} onClick={submit}>
          {flowCopy.next.text}
        </Button>
      </StepBar>
    </div>
  )
}

/** "或", between signing in and the public path. */
function OrLine() {
  return (
    <div aria-hidden="true" className="flex items-center gap-3 text-sm text-cream-muted">
      <span className="h-px flex-1 bg-cream-line" />
      {flowCopy.githubOr.text}
      <span className="h-px flex-1 bg-cream-line" />
    </div>
  )
}

/** While the backend reads the public commits: what it is doing. */
function CommitsLine() {
  return (
    <span role="status" aria-live="polite" className="flex items-center gap-2" data-public-commits>
      <OrbitLoader size="sm" />
      {flowCopy.githubPublicReading.text}
    </span>
  )
}

/** What the public path read, once it has (seen when coming back to this step). */
function PublicCount() {
  const read = useIdentity((s) => (s.commits === 'ready' ? s.commitsRead : null))
  if (!read) return null
  return (
    <p data-legible data-public-count className="text-sm text-cream-muted tabular-nums">
      {flowCopy.githubPublicCount.text
        .replace('{repos}', thousands.format(read.repos))
        .replace('{commits}', thousands.format(read.commits))}
    </p>
  )
}

/** The public commits could not be read: say so; the next press goes on without them. */
function CommitsFailed() {
  return (
    <span role="status" aria-live="polite" data-public-commits="failed">
      {flowCopy.githubPublicFailed.text}
    </span>
  )
}

/** Forget the signed-in account (its token and identity ticket) so another one can sign in. */
function signOut() {
  void revokeAndForget()
  updateSlice('github', { status: 'idle', snapshot: null, via: null, identityTicket: null })
  setLogin('')
}

/** The sign-in button and why it asks for private repos. */
function SignIn() {
  const [busy, setBusy] = useState(false)
  const signIn = () => {
    setBusy(true)
    startGitHubLogin({ returnTo: '/start?step=github' }).catch(() => setBusy(false))
  }
  return (
    <div data-legible data-github-signin className="flex flex-col items-start gap-3">
      <p className="text-sm text-cream-muted">{flowCopy.githubLoginWhy.text}</p>
      <p className="text-sm text-cream-muted">{flowCopy.githubRepoScope.text}</p>
      <Button variant="accent" size="lg" onClick={signIn} disabled={busy}>
        {flowCopy.githubLogin.text}
      </Button>
    </div>
  )
}

/** `@` + login, the state of its lookup, and what comes of it. */
function LoginField({ labelledBy, publicLabel }: { labelledBy: string; publicLabel: boolean }) {
  const login = useIdentity((s) => s.login)
  const status = useIdentity((s) => s.status)
  const confirmed = useConfirmed()
  const input = useRef<HTMLInputElement>(null)
  const line = STATUS_LINE[status]
  const alert = line?.tone === 'alert'

  const editLogin = () => {
    setLogin('')
    input.current?.focus()
  }

  return (
    <div className="flex flex-col gap-4">
      {publicLabel && (
        <p id={`${labelledBy}-public`} data-legible className="text-sm font-bold text-cream-muted">
          {flowCopy.githubPublicLabel.text}
        </p>
      )}
      <Field invalid={alert} data-legible>
        <div className="relative">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-base font-bold text-cream-muted"
          >
            @
          </span>
          {/* The base input, not @/ui's: the `@` prefix needs left padding @/ui's Input owns. */}
          <InputPrimitive
            ref={input}
            value={login}
            onValueChange={(v) => setLogin(v)}
            aria-labelledby={publicLabel ? `${labelledBy}-public` : labelledBy}
            aria-invalid={alert || undefined}
            autoCapitalize="none"
            autoComplete="username"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="next"
            inputMode="text"
            maxLength={64}
            data-github-login
            className="min-h-12 w-full min-w-0 rounded-md border border-hairline bg-surface py-2 pr-4 pl-9 text-base text-cream focus-ring motion-state placeholder:text-cream-faint hover:border-cream-muted focus-visible:border-celestial data-invalid:border-signal"
          />
        </div>
      </Field>

      <p
        role="status"
        aria-live="polite"
        data-legible
        data-lookup={status}
        className={
          alert
            ? 'flex items-center gap-2 text-sm font-medium text-signal'
            : 'flex items-center gap-2 text-sm text-cream-muted'
        }
      >
        {status === 'checking' && <OrbitLoader size="sm" />}
        <span>{line?.text ?? ''}</span>
      </p>

      {confirmed && <ConfirmCard snapshot={confirmed} onNotYou={editLogin} />}
      {confirmed && <PublicCount />}
      {status === 'unavailable' && (
        <p data-legible className="text-sm text-cream-muted">
          {flowCopy.githubUnavailable.text}
        </p>
      )}
    </div>
  )
}

/** "This is really you": avatar, name, login and one number from this year. */
function ConfirmCard({ snapshot, onNotYou }: { snapshot: GitHubSnapshot; onNotYou: () => void }) {
  const [avatarFailed, setAvatarFailed] = useState(false)
  const showAvatar = snapshot.avatarUrl !== '' && !avatarFailed
  return (
    <m.section
      data-legible
      data-confirm-card
      aria-label={snapshot.login}
      className="flex flex-col gap-4 rounded-lg border border-hairline bg-surface p-4"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <div className="flex items-center gap-4">
        {showAvatar ? (
          <img
            src={snapshot.avatarUrl}
            alt=""
            width={56}
            height={56}
            referrerPolicy="no-referrer"
            onError={() => setAvatarFailed(true)}
            className="size-14 shrink-0 rounded-full border border-hairline bg-ink"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex size-14 shrink-0 items-center justify-center rounded-full border border-hairline bg-ink text-2xl font-black text-cream uppercase"
          >
            {snapshot.login.slice(0, 1)}
          </span>
        )}
        <div className="flex min-w-0 flex-col">
          <p className="truncate text-lg font-bold text-cream">{snapshot.name ?? snapshot.login}</p>
          <p className="truncate text-sm text-cream-muted">{`@${snapshot.login}`}</p>
        </div>
      </div>
      <div className="flex items-end justify-between gap-4">
        <p className="flex flex-col">
          <Count value={snapshot.totalContributions} />
          <span className="text-sm text-cream-muted">{flowCopy.githubYear.text}</span>
        </p>
        <button
          type="button"
          onClick={onNotYou}
          data-not-you
          className="inline-flex min-h-11 cursor-pointer items-center rounded-md text-sm font-medium text-cream-muted underline underline-offset-4 focus-ring motion-state hover:text-celestial"
        >
          {flowCopy.githubNotYou.text}
        </button>
      </div>
    </m.section>
  )
}

/** The teaser number counts up once (tabular figures); reduced motion shows it at once. */
function Count({ value }: { value: number }) {
  const reduced = useReducedMotion()
  const n = useMotionValue(reduced ? value : 0)
  const text = useTransform(n, (v) => thousands.format(Math.round(v)))
  useEffect(() => {
    if (reduced) {
      n.set(value)
      return
    }
    const run = animate(n, value, countUpTransition(value))
    return () => run.stop()
  }, [n, value, reduced])
  return (
    <span className="text-3xl font-black text-cream" data-contributions={value}>
      <span className="sr-only">{thousands.format(value)}</span>
      <m.span aria-hidden="true" className="tabular-nums">
        {text}
      </m.span>
    </span>
  )
}
