// F2: who you are on GitHub. A typed login is looked up on the SITCON backend (public data
// only; the server caches the answer in memory for 10 minutes) and confirmed with a card; the snapshot then feeds the stories in
// place of the OAuth sign-in. The login is public, so it is kept for the browser session; the
// snapshot lives in memory only (store.github).

import type { GitHubSnapshot } from '@unwrapped/model'
import { useEffect, useSyncExternalStore } from 'react'

import { getApi, whenBackendReady } from '@/api/backend'
import { isGithubLogin, lookupGithubUser } from '@/api/lookup'
import { STORAGE_KEYS } from '@/data/storage'
import { createStore, store, updateSlice, useStore } from '@/data/store'

export { isGithubLogin } from '@/api/lookup'

/** sessionStorage key for the typed login. */
export const LOGIN_STORAGE_KEY = STORAGE_KEYS.githubLogin
/** Wait this long after the last keystroke before asking (spec: about 400 ms). */
export const LOOKUP_DEBOUNCE_MS = 400

/**
 * Where the lookup of the current login stands.
 * - `idle`: nothing typed.
 * - `invalid`: not a GitHub login.
 * - `checking`: debounce or request in flight.
 * - `ok`: confirmed; the card shows the snapshot in store.github.
 * - `not-found`: 404.
 * - `unavailable`: 429, 503, network or bad answer; the person may go on.
 * - `off`: this backend has no lookup (or there is no backend); the login still helps locally.
 */
export type LookupStatus =
  'idle' | 'invalid' | 'checking' | 'ok' | 'not-found' | 'unavailable' | 'off'

/**
 * Reading the typed login's public commits (the public path, after its trade-off sheet).
 * - `idle`: not asked.
 * - `reading`: the backend is reading them.
 * - `ready`: done; the snapshot carries the git module (or there were none this year).
 * - `failed`: could not read them; the person goes on without (act 1 falls back to the calendar).
 */
export type CommitsStatus = 'idle' | 'reading' | 'ready' | 'failed'

export interface IdentityState {
  /** What is in the field, as typed. */
  login: string
  status: LookupStatus
  commits: CommitsStatus
  /** Repos and commits read on the public path, for the line under the card. */
  commitsRead: { repos: number; commits: number } | null
}

function session(): Storage | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage
  } catch {
    return null
  }
}

function readStoredLogin(): string {
  try {
    const v = session()?.getItem(LOGIN_STORAGE_KEY) ?? ''
    return isGithubLogin(v) ? v : ''
  } catch {
    return ''
  }
}

function writeStoredLogin(login: string): void {
  try {
    if (isGithubLogin(login)) session()?.setItem(LOGIN_STORAGE_KEY, login)
    else session()?.removeItem(LOGIN_STORAGE_KEY)
  } catch {
    // Not remembered; it still holds for this page.
  }
}

function fresh(): IdentityState {
  const login = readStoredLogin()
  return { login, status: login ? 'checking' : 'idle', commits: 'idle', commitsRead: null }
}

export const identityStore = createStore<IdentityState>(fresh())

export function useIdentity<T>(selector: (s: IdentityState) => T): T {
  return useSyncExternalStore(
    identityStore.subscribe,
    () => selector(identityStore.getState()),
    () => selector(identityStore.getState()),
  )
}

/** Strip what people paste around a login: spaces, a leading @, a github.com URL. */
export function cleanLogin(raw: string): string {
  let v = raw.trim()
  const url = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/?#\s]+)/i.exec(v)
  if (url?.[1]) v = url[1]
  return v.replace(/^@+/, '').slice(0, 64)
}

/** Same person on GitHub (logins are case-insensitive). */
export function sameLogin(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase()
}

/** Forget a GitHub snapshot that belongs to someone else than `login`. */
function dropOtherSnapshot(login: string | null): void {
  const gh = store.getState().github
  if (gh.snapshot && (login === null || !sameLogin(gh.snapshot.login, login))) {
    updateSlice('github', { snapshot: null, via: null, status: 'idle' })
  }
}

export function setLogin(raw: string): void {
  const login = cleanLogin(raw)
  const status: LookupStatus = login === '' ? 'idle' : isGithubLogin(login) ? 'checking' : 'invalid'
  identityStore.setState({ login, status, commits: 'idle', commitsRead: null })
  writeStoredLogin(login)
  dropOtherSnapshot(isGithubLogin(login) ? login : null)
}

/** The login that goes into the command: validated, or null (nothing typed, 404). */
export function commandLogin(s: IdentityState = identityStore.getState()): string | null {
  if (!isGithubLogin(s.login)) return null
  return s.status === 'not-found' ? null : s.login
}

/** May the person go on from F2? */
export function canContinue(s: IdentityState): boolean {
  return isGithubLogin(s.login) && s.status !== 'not-found'
}

/** The confirmed snapshot for the typed login, if any. */
export function useConfirmed(): GitHubSnapshot | null {
  const login = useIdentity((s) => s.login)
  const snapshot = useStore((s) => s.github.snapshot)
  if (!snapshot || !sameLogin(snapshot.login, login)) return null
  return snapshot
}

/** Is a lookup possible on this backend? Waits for /v1/meta. */
async function lookupBase(): Promise<string | null> {
  await whenBackendReady()
  const b = store.getState().backend
  if (!getApi() || b.base === null || b.features.githubLookup !== true) return null
  return b.base
}

/**
 * Run the lookup for the current login, debounced, cancelling the one before. Mount once, on
 * F2. An OAuth snapshot for the same login counts as confirmed without asking again.
 */
export function useLoginLookup(): void {
  const login = useIdentity((s) => s.login)

  useEffect(() => {
    if (!isGithubLogin(login)) return
    const settle = (status: LookupStatus) => {
      if (sameLogin(identityStore.getState().login, login)) identityStore.setState({ status })
    }
    const have = store.getState().github.snapshot
    if (have && sameLogin(have.login, login)) {
      settle('ok')
      return
    }
    settle('checking')
    const abort = new AbortController()
    const timer = setTimeout(() => {
      void (async () => {
        const base = await lookupBase()
        if (abort.signal.aborted) return
        if (base === null) return settle('off')
        try {
          const result = await lookupGithubUser(base, login, { signal: abort.signal })
          if (abort.signal.aborted) return
          if (result.kind === 'ok') {
            updateSlice('github', { status: 'ready', snapshot: result.snapshot, via: 'lookup' })
            // GitHub's own spelling from here on: the card, the session and --github.
            const canonical = result.snapshot.login
            if (canonical !== login && identityStore.getState().login === login) {
              identityStore.setState({ login: canonical })
              writeStoredLogin(canonical)
            }
          }
          settle(result.kind)
        } catch {
          // Aborted: a newer lookup owns the state.
        }
      })()
    }, LOOKUP_DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
      abort.abort()
    }
  }, [login])
}

let commitsAbort: AbortController | null = null

/**
 * The public path: read the confirmed login's 2026 commits in public repos through the backend
 * and put the git module on the snapshot, so act 1 plays as it does after signing in. Called
 * once the person has chosen the public path (its sheet confirmed); resolves when done or failed.
 */
export async function startPublicCommits(): Promise<void> {
  const { login, commits } = identityStore.getState()
  const snapshot = store.getState().github.snapshot
  if (!snapshot || !sameLogin(snapshot.login, login)) return
  if (commits === 'reading' || commits === 'ready' || snapshot.git) {
    if (snapshot.git) identityStore.setState({ commits: 'ready' })
    return
  }
  commitsAbort?.abort()
  const abort = new AbortController()
  commitsAbort = abort
  identityStore.setState({ commits: 'reading' })
  const base = await lookupBase()
  if (abort.signal.aborted) return
  if (base === null) {
    identityStore.setState({ commits: 'failed' })
    return
  }
  try {
    const { loadPublicCommits } = await import('./public-commits')
    const result = await loadPublicCommits(base, snapshot.login, abort.signal)
    if (abort.signal.aborted) return
    const now = store.getState().github.snapshot
    if (result.kind !== 'ok' || !now || !sameLogin(now.login, snapshot.login)) {
      identityStore.setState({ commits: 'failed' })
      return
    }
    if (result.git) updateSlice('github', { snapshot: { ...now, git: result.git } })
    identityStore.setState({
      commits: 'ready',
      commitsRead: { repos: result.repos, commits: result.commits },
    })
  } catch {
    if (!abort.signal.aborted) identityStore.setState({ commits: 'failed' })
  }
}

/** Test hook: as a fresh page with an empty session. */
export function resetIdentityForTests(): void {
  identityStore.setState(fresh())
}
