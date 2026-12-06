import { Input as InputPrimitive } from '@base-ui/react/input'
import { flowCopy } from '@unwrapped/content/copy/flow'
import type { GitHubSnapshot } from '@unwrapped/model'
import { animate, m, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'

import { canUseGithubLogin } from '@/api/backend'
import { revokeAndForget, startGitHubLogin } from '@/auth/github'
import { updateSlice, useStore } from '@/data/store'
import { countUpTransition } from '@/styles/motion'
import { Button, Field, FieldDescription, Input } from '@/ui'

import { StepBar } from './flow-steps'
import { OrbitLoader } from './orbit-loader'
import {
  canContinue,
  identityStore,
  type LookupStatus,
  setLogin,
  setNoGithub,
  useConfirmed,
  useIdentity,
  useLoginLookup,
} from './identity'
import { modulesScene } from './scenes'
import { setNickname, useFlow } from './state'
import { Enter, useFlowScene } from './ui'

const thousands = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 0 })

/** The one line under the field for each lookup state (null: nothing to say). */
const STATUS_LINE: Partial<Record<LookupStatus, { text: string; tone: 'quiet' | 'alert' }>> = {
  checking: { text: flowCopy.githubChecking.text, tone: 'quiet' },
  invalid: { text: flowCopy.githubInvalid.text, tone: 'alert' },
  'not-found': { text: flowCopy.githubNotFound.text, tone: 'alert' },
}

/**
 * F2 (storyboard §F2): sign in with GitHub. Back from OAuth, a card confirms who it is (avatar,
 * name, this year's contributions). Only when this backend cannot do the sign-in does the step
 * fall back to typing a username for the public lookup. No GitHub: a nickname for the cards.
 */
export function GithubStep({ onNext }: { onNext: () => void }) {
  const noGithub = useIdentity((s) => s.noGithub)
  const ready = useIdentity(canContinue)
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

  const submit = () => {
    if (ready) onNext()
  }

  return (
    <div className="flex flex-1 flex-col">
      <Enter at={80} className="mt-8">
        <h1 id={titleId} data-legible className="text-2xl font-black text-cream">
          {noGithub ? flowCopy.nicknameTitle.text : flowCopy.githubTitle.text}
        </h1>
      </Enter>
      <Enter at={160} className="mt-4">
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          {noGithub ? <NicknameField labelledBy={titleId} /> : <GithubField labelledBy={titleId} />}
        </form>
      </Enter>

      <div className="flex-1" />

      <StepBar at={400}>
        <Button variant="secondary" size="lg" onClick={() => setNoGithub(!noGithub)} data-no-github>
          {noGithub ? flowCopy.haveGithub.text : flowCopy.noGithub.text}
        </Button>
        <Button variant="accent" size="lg" disabled={!ready} onClick={submit}>
          {flowCopy.next.text}
        </Button>
      </StepBar>
    </div>
  )
}

/** Sign in with GitHub when this backend can; else type the login for the public lookup. */
function GithubField({ labelledBy }: { labelledBy: string }) {
  const backend = useStore((s) => s.backend)
  const confirmed = useConfirmed()
  if (!canUseGithubLogin(backend)) return <LoginField labelledBy={labelledBy} />
  if (confirmed) return <ConfirmCard snapshot={confirmed} onNotYou={signOut} />
  return <SignIn />
}

/** Forget the signed-in account (its token and identity ticket) so another one can sign in. */
function signOut() {
  void revokeAndForget()
  updateSlice('github', { status: 'idle', snapshot: null, identityTicket: null })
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
function LoginField({ labelledBy }: { labelledBy: string }) {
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
            aria-labelledby={labelledBy}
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
      {(status === 'unavailable' || status === 'off') && <OAuthFallback status={status} />}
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

/**
 * The lookup could not answer (busy, off, unreachable): the person goes on with the login, and
 * whoever wants their GitHub stories can still sign in.
 */
function OAuthFallback({ status }: { status: 'unavailable' | 'off' }) {
  const backend = useStore((s) => s.backend)
  const [busy, setBusy] = useState(false)
  if (!canUseGithubLogin(backend)) {
    return status === 'unavailable' ? (
      <p data-legible className="text-sm text-cream-muted">
        {flowCopy.githubUnavailable.text}
      </p>
    ) : null
  }
  const signIn = () => {
    setBusy(true)
    startGitHubLogin({ returnTo: '/start?step=github' }).catch(() => setBusy(false))
  }
  return (
    <div data-legible data-oauth-fallback className="flex flex-col items-start gap-2">
      <p className="text-sm text-cream-muted">
        {status === 'unavailable' ? flowCopy.githubUnavailable.text : flowCopy.githubLoginWhy.text}
      </p>
      <Button variant="secondary" onClick={signIn} disabled={busy}>
        {flowCopy.githubLogin.text}
      </Button>
    </div>
  )
}

/** No GitHub: the name printed on the cards. */
function NicknameField({ labelledBy }: { labelledBy: string }) {
  const nickname = useStore((s) => s.payload.nickname)
  return (
    <Field data-legible>
      <Input
        value={nickname ?? ''}
        maxLength={24}
        autoComplete="nickname"
        enterKeyHint="next"
        aria-labelledby={labelledBy}
        onValueChange={(value) => setNickname(value)}
        data-nickname
      />
      <FieldDescription>{flowCopy.nicknameHint.text}</FieldDescription>
    </Field>
  )
}
