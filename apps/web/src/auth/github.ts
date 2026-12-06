// GitHub OAuth with PKCE (S256) and state, through an allow-listed backend only.
//
// The token lives in the store's github slice (memory) for as long as one task needs it,
// is cleared from the store before revoke is even sent, and is never written to any storage.
// revoke.ts keeps it until the backend confirmed the revoke (retries, pagehide).
//
// The backend's exchange also returns an identity ticket: a signed, 2-hour proof of who logged
// in, which community groups accept instead of a GitHub token. It stays in the store's github
// slice (memory only) and is sent only from pages where GTM never loads (T1 F-WEB-3). A login
// made only to prove identity asks for no scope, and its token is revoked right after the
// exchange; only the ticket is kept.

import type { IdentityTicket } from '@unwrapped/model'

import { gtmLoaded, isGtmRoute } from '../analytics'
import { canUseGithubLogin, getApi, whenBackendReady } from '../api/backend'
import { call } from '../api/client'
import { readJson, STORAGE_KEYS, writeJson } from '../data/storage'
import { store, updateSlice } from '../data/store'
import type { CommitProgress } from './commits'
import { holdToken, revokeToken } from './revoke'
import { applyReferrerPolicy, scrubSensitiveUrl } from './scrub'
import { fetchGitHubSnapshot, type GitHubProfilePreview } from './snapshot'

export const GITHUB_AUTHORIZE = 'https://github.com/login/oauth/authorize'
// The year-data login. `read:user` reads the profile and contributions. `repo` is the only scope
// that lets GitHub name the user's private repos (stories 1.5, 1.6, 1.9); keeping it is a
// product decision, and Unwrapped only ever reads with it. No `user:email`: nothing uses the
// user's addresses (the prompt's --emails are typed by the user).
export const GITHUB_SCOPE = 'read:user repo'
// The identity login (joining a group) asks for no scope at all: GitHub then grants read access
// to public information only, which is enough for the backend to read the user id. GitHub would
// reuse scopes from an earlier grant, but every token is revoked with its grant right after use.
export const IDENTITY_SCOPE = ''
/** An unanswered authorization expires after this long. */
const PENDING_TTL_MS = 10 * 60_000
/** A ticket this close to its expiry is not used: the request could reach the backend too late. */
const TICKET_MARGIN_MS = 60_000

export type AuthPurpose = 'snapshot' | 'identity'

export type AuthErrorCode =
  | 'untrusted-backend'
  | 'github-unavailable'
  | 'denied'
  | 'state-mismatch'
  | 'backend-mismatch'
  | 'exchange-failed'
  | 'snapshot-failed'
  | 'no-token'
  /** No identity ticket on this page (or it expired): log in again for identity. */
  | 'no-ticket'
  /** Identity tickets are never used where GTM may run (/, or once it loaded). */
  | 'gtm-page'

export class AuthError extends Error {
  constructor(
    readonly code: AuthErrorCode,
    options?: { cause?: unknown },
  ) {
    super(`GitHub login failed: ${code}`, options)
    this.name = 'AuthError'
  }
}

interface Pending {
  verifier: string
  state: string
  /** Backend base when the user left; the callback must come back to the same one. */
  backend: string
  purpose: AuthPurpose
  /** App path to go to after an identity login. */
  returnTo: string | null
  createdAt: number
}

// ---------------------------------------------------------------------------
// PKCE

function base64url(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function randomToken(byteLength: number): string {
  return base64url(crypto.getRandomValues(new Uint8Array(byteLength)))
}

/** 43-char verifier from 32 random bytes, and its S256 challenge. */
export async function createPkce(): Promise<{ verifier: string; challenge: string }> {
  const verifier = randomToken(32)
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return { verifier, challenge: base64url(new Uint8Array(digest)) }
}

/** `{origin}{base}auth/github`, registered on each environment's OAuth App. */
export function redirectUri(): string {
  return `${globalThis.location.origin}${import.meta.env.BASE_URL}auth/github`
}

function readPending(): Pending | null {
  const raw = readJson('session', STORAGE_KEYS.oauthPending)
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Partial<Pending>
  if (
    typeof r.verifier !== 'string' ||
    typeof r.state !== 'string' ||
    typeof r.backend !== 'string' ||
    (r.purpose !== 'snapshot' && r.purpose !== 'identity') ||
    typeof r.createdAt !== 'number'
  ) {
    return null
  }
  return {
    verifier: r.verifier,
    state: r.state,
    backend: r.backend,
    purpose: r.purpose,
    returnTo: typeof r.returnTo === 'string' ? r.returnTo : null,
    createdAt: r.createdAt,
  }
}

// ---------------------------------------------------------------------------
// Start

export interface StartOptions {
  purpose?: AuthPurpose
  returnTo?: string | null
  /** Replaced in tests; defaults to location.assign. */
  navigate?: (url: string) => void
}

/**
 * Leave for GitHub's authorize page. Throws AuthError('untrusted-backend') for a backend
 * outside the allow-list, even a confirmed one, and 'github-unavailable' when the backend
 * does not offer the exchange.
 */
export async function startGitHubLogin(options: StartOptions = {}): Promise<void> {
  const b = store.getState().backend
  if (b.base !== null && b.untrusted) throw new AuthError('untrusted-backend')
  if (!canUseGithubLogin(b) || b.base === null || b.githubClientId === null) {
    throw new AuthError('github-unavailable')
  }
  const { verifier, challenge } = await createPkce()
  const state = randomToken(16)
  const pending: Pending = {
    verifier,
    state,
    backend: b.base,
    purpose: options.purpose ?? 'snapshot',
    returnTo: options.returnTo ?? null,
    createdAt: Date.now(),
  }
  writeJson('session', STORAGE_KEYS.oauthPending, pending)
  const url = new URL(GITHUB_AUTHORIZE)
  url.searchParams.set('client_id', b.githubClientId)
  url.searchParams.set('redirect_uri', redirectUri())
  const scope = pending.purpose === 'identity' ? IDENTITY_SCOPE : GITHUB_SCOPE
  if (scope) url.searchParams.set('scope', scope)
  url.searchParams.set('state', state)
  url.searchParams.set('code_challenge', challenge)
  url.searchParams.set('code_challenge_method', 'S256')
  url.searchParams.set('allow_signup', 'false')
  updateSlice('github', { status: 'authorizing' })
  ;(options.navigate ?? ((u: string) => globalThis.location.assign(u)))(url.href)
}

/**
 * Log in again only to prove who the user is (join or create a community group), when there is
 * no usable identity ticket. No scope is asked for. After the callback only the ticket is kept;
 * use it through identityAuthorization on the `returnTo` page, which must be a page where GTM
 * never loads (anything but /).
 */
export function reauthForIdentity(
  returnTo: string,
  navigate?: (url: string) => void,
): Promise<void> {
  if (isGtmRoute(new URL(returnTo, globalThis.location.origin).pathname)) {
    return Promise.reject(new AuthError('gtm-page'))
  }
  return startGitHubLogin({ purpose: 'identity', returnTo, ...(navigate ? { navigate } : {}) })
}

// ---------------------------------------------------------------------------
// Revoke

/** Backend the current token came through; revoke goes there even if the selection changed. */
let tokenBase: string | null = null

/**
 * Clear the token from the store at once, then revoke it in the background (retries and the
 * pagehide keepalive live in revoke.ts). Callers do not wait for it; the returned promise
 * (true when the backend confirmed) is for tests. Never rejects.
 */
export function revokeAndForget(): Promise<boolean> {
  const token = store.getState().github.token
  if (token === null) return Promise.resolve(true)
  updateSlice('github', { token: null })
  const base = tokenBase ?? store.getState().backend.base
  tokenBase = null
  return base !== null ? revokeToken(token, base) : Promise.resolve(false)
}

// ---------------------------------------------------------------------------
// Callback

export interface CompleteResult {
  purpose: AuthPurpose
  returnTo: string | null
}

export type AuthStage = 'exchanging' | 'profile' | 'history' | 'commits'

export interface AuthProgress {
  stage: AuthStage
  preview?: GitHubProfilePreview
  /** Stage 'commits': how far reading this year's commits got. */
  commits?: CommitProgress
}

export interface CompleteOptions {
  onProgress?: (progress: AuthProgress) => void
}

/** The ticket in a token response, or null when it is absent or malformed. */
function ticketFrom(res: {
  identity_ticket?: string
  identity_ticket_expires_at?: string
}): IdentityTicket | null {
  const value = res.identity_ticket
  const expiresAt = Date.parse(res.identity_ticket_expires_at ?? '')
  if (
    typeof value !== 'string' ||
    value.length > 512 ||
    !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value)
  )
    return null
  return Number.isFinite(expiresAt) ? { value, expiresAt } : null
}

/**
 * Handle `/auth/github?code=…&state=…`. The URL is scrubbed synchronously, before any await, so
 * nothing loaded later can read the code. For 'snapshot' the GitHub data is fetched into the
 * store and the token revoked; for 'identity' the token is revoked at once. Either way the
 * identity ticket from the exchange replaces any earlier one; an identity login without a
 * ticket fails with 'no-ticket'.
 */
export async function completeGitHubLogin(options: CompleteOptions = {}): Promise<CompleteResult> {
  applyReferrerPolicy('/auth/github')
  const params = scrubSensitiveUrl()
  const pending = readPending()
  writeJson('session', STORAGE_KEYS.oauthPending, null)
  try {
    if (params.error) throw new AuthError('denied')
    if (
      !pending ||
      !params.state ||
      !params.code ||
      params.state !== pending.state ||
      Date.now() - pending.createdAt > PENDING_TTL_MS
    ) {
      throw new AuthError('state-mismatch')
    }
    await whenBackendReady()
    const b = store.getState().backend
    if (b.base !== pending.backend) throw new AuthError('backend-mismatch')
    if (b.untrusted) throw new AuthError('untrusted-backend')
    if (!canUseGithubLogin(b)) throw new AuthError('github-unavailable')
    const api = getApi()
    if (!api) throw new AuthError('github-unavailable')

    updateSlice('github', { status: 'fetching' })
    options.onProgress?.({ stage: 'exchanging' })
    let token: string | undefined
    let ticket: IdentityTicket | null
    try {
      const res = await call(
        api.POST('/v1/github/token', {
          body: { code: params.code, code_verifier: pending.verifier, redirect_uri: redirectUri() },
        }),
      )
      token = res.access_token
      ticket = ticketFrom(res)
    } catch (cause) {
      throw new AuthError('exchange-failed', { cause })
    }
    if (!token) throw new AuthError('no-token')
    tokenBase = pending.backend
    holdToken(token, pending.backend)
    updateSlice('github', { token })

    if (pending.purpose === 'identity') {
      // The backend already read the user; the token has nothing left to do.
      token = undefined
      void revokeAndForget()
      if (!ticket) throw new AuthError('no-ticket')
      updateSlice('github', {
        status: store.getState().github.snapshot ? 'ready' : 'idle',
        identityTicket: ticket,
      })
      return { purpose: 'identity', returnTo: pending.returnTo }
    }

    options.onProgress?.({ stage: 'profile' })
    try {
      let preview: GitHubProfilePreview | undefined
      const snapshot = await fetchGitHubSnapshot(token, {
        onProfile: (p) => {
          preview = p
          options.onProgress?.({ stage: 'history', preview: p })
        },
        // Commits are read alongside the history and take longest: once their repo list is
        // known the page follows them.
        onCommits: (commits) => options.onProgress?.({ stage: 'commits', preview, commits }),
      })
      updateSlice('github', { status: 'ready', snapshot, identityTicket: ticket })
    } catch (cause) {
      throw new AuthError('snapshot-failed', { cause })
    } finally {
      token = undefined
      // Resolve as soon as the snapshot is in the store; revoke keeps retrying on its own.
      void revokeAndForget()
    }
    return { purpose: 'snapshot', returnTo: pending.returnTo }
  } catch (error) {
    updateSlice('github', { status: 'error' })
    void revokeAndForget()
    throw error
  }
}

// ---------------------------------------------------------------------------
// Identity ticket

/** Drop the identity ticket (sign-out, refused by the backend, or a page where GTM may run). */
export function forgetIdentityTicket(): void {
  if (store.getState().github.identityTicket) updateSlice('github', { identityTicket: null })
}

/**
 * The `Authorization` header value (`Ticket <ticket>`) that proves the identity of this page's
 * last GitHub login. Throws AuthError 'no-ticket' when there is none or it expires within a
 * minute (call reauthForIdentity), and 'gtm-page' on pages where GTM may run, dropping the
 * ticket there.
 */
export function identityAuthorization(now: number = Date.now()): string {
  if (isGtmRoute() || gtmLoaded()) {
    forgetIdentityTicket()
    throw new AuthError('gtm-page')
  }
  const ticket = store.getState().github.identityTicket
  if (!ticket) throw new AuthError('no-ticket')
  if (ticket.expiresAt - TICKET_MARGIN_MS <= now) {
    forgetIdentityTicket()
    throw new AuthError('no-ticket')
  }
  return `Ticket ${ticket.value}`
}

/** True when identityAuthorization would succeed now. */
export function hasIdentityTicket(now: number = Date.now()): boolean {
  try {
    identityAuthorization(now)
    return true
  } catch {
    return false
  }
}
