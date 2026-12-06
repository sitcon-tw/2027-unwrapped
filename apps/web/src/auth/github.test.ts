import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { loadGtm, resetAnalyticsForTests } from '../analytics'
import {
  confirmBackend,
  initBackend,
  resetBackendForTests,
  saveBackendSetting,
} from '../api/backend'
import { allStorage, json, META_ON, mockFetch, type Route } from '../api/mock-backend.test-helper'
import { STORAGE_KEYS } from '../data/storage'
import { initialState, store } from '../data/store'
import recorded from './fixtures/github-recorded.json'
import {
  AuthError,
  completeGitHubLogin,
  hasIdentityTicket,
  identityAuthorization,
  reauthForIdentity,
  startGitHubLogin,
} from './github'
import { GITHUB_GRAPHQL } from './snapshot'

const TRUSTED = 'https://api.unwrapped.test'
const EVIL = 'https://evil.example'
const TOKEN = 'gho_TOPSECRETtoken1234567890'
const TICKET = `${'P'.repeat(55)}.${'S'.repeat(43)}`
const TICKET_TTL_MS = 2 * 3600_000

function tokenResponse(over: Record<string, unknown> = {}) {
  return json({
    access_token: TOKEN,
    token_type: 'bearer',
    scope: 'read:user,repo',
    identity_ticket: TICKET,
    identity_ticket_expires_at: new Date(Date.now() + TICKET_TTL_MS).toISOString(),
    ...over,
  })
}

function routes(over: Record<string, Route> = {}): Record<string, Route> {
  return {
    'config.json': () => json({ apiBase: TRUSTED, allowedBackends: [TRUSTED] }),
    [`GET ${EVIL}/v1/meta`]: () => json(META_ON),
    [`GET ${TRUSTED}/v1/meta`]: () => json(META_ON),
    [`POST ${TRUSTED}/v1/github/token`]: () => tokenResponse(),
    [`POST ${TRUSTED}/v1/github/revoke`]: () => new Response(null, { status: 204 }),
    [`POST ${GITHUB_GRAPHQL}`]: (_req, body) =>
      json(
        (body as { query: string }).query.includes('UnwrappedSnapshot')
          ? recorded.graphqlSnapshot
          : recorded.graphqlFollowUp,
      ),
    ...over,
  }
}

/** Leave for GitHub, then come back to /auth/github with GitHub's parameters. */
async function roundTrip(opts: { state?: string; purpose?: 'identity' } = {}) {
  let authorizeUrl = ''
  const navigate = (u: string) => {
    authorizeUrl = u
  }
  if (opts.purpose === 'identity') await reauthForIdentity('/groups', navigate)
  else await startGitHubLogin({ navigate })
  const state = opts.state ?? new URL(authorizeUrl).searchParams.get('state')!
  history.replaceState(null, '', `/auth/github?code=abc123&state=${encodeURIComponent(state)}`)
  return new URL(authorizeUrl)
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  store.setState(initialState())
  resetBackendForTests()
  resetAnalyticsForTests()
  history.replaceState(null, '', '/')
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('startGitHubLogin', () => {
  it('sends the user to GitHub with PKCE S256, state and the right scope', async () => {
    mockFetch(routes())
    await initBackend(false)
    const url = await roundTrip()
    expect(url.origin + url.pathname).toBe('https://github.com/login/oauth/authorize')
    const p = url.searchParams
    expect(p.get('client_id')).toBe('Iv1.testclient')
    // No user:email: nothing reads the user's addresses.
    expect(p.get('scope')).toBe('read:user repo')
    expect(p.get('redirect_uri')).toBe(`${location.origin}/auth/github`)
    expect(p.get('code_challenge_method')).toBe('S256')
    expect(p.get('code_challenge')).toMatch(/^[A-Za-z0-9_-]{43}$/)
    const pending = JSON.parse(sessionStorage.getItem(STORAGE_KEYS.oauthPending)!) as Record<
      string,
      unknown
    >
    expect(pending).toMatchObject({ state: p.get('state'), backend: TRUSTED, purpose: 'snapshot' })
    expect(pending.verifier).toMatch(/^[A-Za-z0-9_-]{43}$/)
    // challenge = base64url(sha256(verifier))
    const digest = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(pending.verifier as string),
    )
    const expected = btoa(String.fromCharCode(...new Uint8Array(digest)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '')
    expect(p.get('code_challenge')).toBe(expected)
  })

  it('refuses a backend outside the allow-list, even after confirmation', async () => {
    mockFetch(routes())
    await initBackend(false)
    await saveBackendSetting(EVIL, false)
    await confirmBackend(false)
    expect(store.getState().backend).toMatchObject({
      base: EVIL,
      untrusted: true,
      confirmed: true,
      status: 'online',
      features: { github: true },
    })
    const navigate = vi.fn()
    await expect(startGitHubLogin({ navigate })).rejects.toMatchObject({
      code: 'untrusted-backend',
    })
    expect(navigate).not.toHaveBeenCalled()
    expect(sessionStorage.getItem(STORAGE_KEYS.oauthPending)).toBeNull()
  })

  it('refuses when the backend has no GitHub feature', async () => {
    mockFetch(
      routes({
        [`GET ${TRUSTED}/v1/meta`]: () =>
          json({
            ...META_ON,
            features: { ...META_ON.features, github: false },
            github_client_id: null,
          }),
      }),
    )
    await initBackend(false)
    await expect(startGitHubLogin({ navigate: vi.fn() })).rejects.toMatchObject({
      code: 'github-unavailable',
    })
  })
})

describe('completeGitHubLogin', () => {
  it('scrubs code/state from the URL before any request, then exchanges, snapshots and revokes', async () => {
    const { calls } = mockFetch(routes())
    await initBackend(false)
    await roundTrip()
    const before = calls.length
    const replace = vi.spyOn(history, 'replaceState')

    const pending = completeGitHubLogin()
    // Synchronously, before the first await: the address bar is already clean.
    expect(location.search).toBe('')
    expect(replace).toHaveBeenCalledTimes(1)
    await expect(pending).resolves.toEqual({ purpose: 'snapshot', returnTo: null })
    // revoke runs in the background
    await vi.waitFor(() =>
      expect(calls.filter((c) => c.url === `${TRUSTED}/v1/github/revoke`)).toHaveLength(1),
    )

    const after = calls.slice(before)
    for (const c of after) {
      expect(c.locationAtCall).not.toMatch(/code=|state=/)
    }
    const exchange = after.find((c) => c.url === `${TRUSTED}/v1/github/token`)!
    expect(exchange.body).toMatchObject({
      code: 'abc123',
      redirect_uri: `${location.origin}/auth/github`,
    })
    expect((exchange.body as { code_verifier: string }).code_verifier).toMatch(
      /^[A-Za-z0-9_-]{43}$/,
    )

    const revoke = after.filter((c) => c.url === `${TRUSTED}/v1/github/revoke`)
    expect(revoke).toHaveLength(1)
    expect(revoke[0]!.body).toEqual({ token: TOKEN })
    // revoke is the last request, after every GitHub call
    expect(after.at(-1)!.url).toBe(`${TRUSTED}/v1/github/revoke`)

    // Only GraphQL reaches GitHub: no REST call such as /user/emails.
    expect(
      after.filter((c) => c.url.startsWith('https://api.github.com/')).map((c) => c.url),
    ).toEqual([GITHUB_GRAPHQL, GITHUB_GRAPHQL])

    const gh = store.getState().github
    expect(gh.token).toBeNull()
    expect(gh.status).toBe('ready')
    expect(gh.snapshot?.login).toBe('octo-cat')
    expect(JSON.stringify(store.getState())).not.toContain(TOKEN)
    expect(allStorage()).not.toContain(TOKEN)
    expect(allStorage()).not.toContain('abc123')
    expect(sessionStorage.getItem(STORAGE_KEYS.oauthPending)).toBeNull()
    // The identity ticket from the same exchange stays in memory, never in Web Storage.
    expect(gh.identityTicket?.value).toBe(TICKET)
    expect(allStorage()).not.toContain(TICKET)
  })

  it('keeps no ticket when the backend sent none (or a malformed one)', async () => {
    for (const over of [
      { identity_ticket: undefined, identity_ticket_expires_at: undefined },
      { identity_ticket: 'not a ticket' },
      { identity_ticket_expires_at: 'soon' },
    ]) {
      store.setState(initialState())
      store.setState({
        github: {
          ...initialState().github,
          identityTicket: { value: 'old.one', expiresAt: Date.now() + 60 * 60_000 },
        },
      })
      mockFetch(routes({ [`POST ${TRUSTED}/v1/github/token`]: () => tokenResponse(over) }))
      await initBackend(false)
      await roundTrip()
      await expect(completeGitHubLogin()).resolves.toMatchObject({ purpose: 'snapshot' })
      // The login still succeeds, and an older ticket (maybe another account's) is gone.
      expect(store.getState().github.snapshot?.login).toBe('octo-cat')
      expect(store.getState().github.identityTicket).toBeNull()
    }
  })

  it('clears the token from memory before revoke is sent', async () => {
    let tokenDuringRevoke: string | null = 'unset'
    mockFetch(
      routes({
        [`POST ${TRUSTED}/v1/github/revoke`]: () => {
          tokenDuringRevoke = store.getState().github.token
          return new Response(null, { status: 204 })
        },
      }),
    )
    await initBackend(false)
    await roundTrip()
    await completeGitHubLogin()
    await vi.waitFor(() => expect(tokenDuringRevoke).not.toBe('unset'))
    expect(tokenDuringRevoke).toBeNull()
  })

  it('still revokes and clears memory when the GitHub queries fail', async () => {
    const { calls } = mockFetch(
      routes({ [`POST ${GITHUB_GRAPHQL}`]: () => json({ message: 'x' }, 502) }),
    )
    await initBackend(false)
    await roundTrip()
    await expect(completeGitHubLogin()).rejects.toMatchObject({ code: 'snapshot-failed' })
    await vi.waitFor(() =>
      expect(calls.filter((c) => c.url.endsWith('/v1/github/revoke'))).toHaveLength(1),
    )
    expect(store.getState().github).toMatchObject({ token: null, status: 'error' })
    expect(allStorage()).not.toContain(TOKEN)
  })

  it('rejects a state that does not match, without exchanging the code', async () => {
    const { calls } = mockFetch(routes())
    await initBackend(false)
    await roundTrip({ state: 'forged-state' })
    await expect(completeGitHubLogin()).rejects.toMatchObject({ code: 'state-mismatch' })
    expect(calls.some((c) => c.url.endsWith('/v1/github/token'))).toBe(false)
    expect(location.search).toBe('')
    expect(store.getState().github.token).toBeNull()
  })

  it('rejects a callback without a pending login (no sessionStorage record)', async () => {
    const { calls } = mockFetch(routes())
    await initBackend(false)
    history.replaceState(null, '', '/auth/github?code=abc123&state=whatever')
    await expect(completeGitHubLogin()).rejects.toBeInstanceOf(AuthError)
    expect(calls.some((c) => c.url.endsWith('/v1/github/token'))).toBe(false)
  })

  it('rejects when the backend changed since the user left', async () => {
    const { calls } = mockFetch(
      routes({
        'config.json': () =>
          json({ apiBase: TRUSTED, allowedBackends: [TRUSTED, 'https://other.test'] }),
        'GET https://other.test/v1/meta': () => json(META_ON),
      }),
    )
    await initBackend(false)
    await roundTrip()
    localStorage.setItem(
      STORAGE_KEYS.backendSetting,
      JSON.stringify({ base: 'https://other.test', confirmed: false }),
    )
    await initBackend(false)
    await expect(completeGitHubLogin()).rejects.toMatchObject({ code: 'backend-mismatch' })
    expect(calls.some((c) => c.url.endsWith('/v1/github/token'))).toBe(false)
  })

  it('reports a denied authorization and scrubs the error', async () => {
    mockFetch(routes())
    await initBackend(false)
    history.replaceState(null, '', '/auth/github?error=access_denied&state=s')
    await expect(completeGitHubLogin()).rejects.toMatchObject({ code: 'denied' })
    expect(location.search).toBe('')
  })
})

describe('identity login (F-WEB-3)', () => {
  it('asks GitHub for no scope at all', async () => {
    mockFetch(routes())
    await initBackend(false)
    const url = await roundTrip({ purpose: 'identity' })
    expect(url.searchParams.has('scope')).toBe(false)
    expect(url.searchParams.get('code_challenge_method')).toBe('S256')
  })

  it('keeps only the ticket: the token is revoked at once and GitHub is never queried', async () => {
    const { calls } = mockFetch(routes())
    await initBackend(false)
    await roundTrip({ purpose: 'identity' })
    await expect(completeGitHubLogin()).resolves.toEqual({
      purpose: 'identity',
      returnTo: '/groups',
    })
    expect(store.getState().github.token).toBeNull()
    await vi.waitFor(() =>
      expect(calls.filter((c) => c.url.endsWith('/v1/github/revoke'))).toHaveLength(1),
    )
    expect(calls.find((c) => c.url.endsWith('/v1/github/revoke'))!.body).toEqual({ token: TOKEN })
    expect(calls.some((c) => c.url.startsWith('https://api.github.com/'))).toBe(false)
    expect(store.getState().github.identityTicket?.value).toBe(TICKET)
    expect(JSON.stringify(store.getState())).not.toContain(TOKEN)
    expect(allStorage()).not.toContain(TOKEN)
    expect(allStorage()).not.toContain(TICKET)

    history.replaceState(null, '', '/groups')
    expect(identityAuthorization()).toBe(`Ticket ${TICKET}`)
  })

  it('fails without a ticket, and still revokes the token', async () => {
    const { calls } = mockFetch(
      routes({
        [`POST ${TRUSTED}/v1/github/token`]: () =>
          tokenResponse({ identity_ticket: undefined, identity_ticket_expires_at: undefined }),
      }),
    )
    await initBackend(false)
    await roundTrip({ purpose: 'identity' })
    await expect(completeGitHubLogin()).rejects.toMatchObject({ code: 'no-ticket' })
    await vi.waitFor(() =>
      expect(calls.filter((c) => c.url.endsWith('/v1/github/revoke'))).toHaveLength(1),
    )
    expect(store.getState().github).toMatchObject({ token: null, status: 'error' })
  })

  it.each(['/', '/?x=1'])('refuses an identity login returning to %s', async (path) => {
    mockFetch(routes())
    await initBackend(false)
    const navigate = vi.fn()
    await expect(reauthForIdentity(path, navigate)).rejects.toMatchObject({ code: 'gtm-page' })
    expect(navigate).not.toHaveBeenCalled()
  })
})

describe('identityAuthorization', () => {
  const setTicket = (expiresAt: number) =>
    store.setState({
      github: { ...initialState().github, identityTicket: { value: TICKET, expiresAt } },
    })

  it('is the ticket while it has more than a minute left', () => {
    history.replaceState(null, '', '/groups')
    const now = Date.now()
    setTicket(now + 61_000)
    expect(identityAuthorization(now)).toBe(`Ticket ${TICKET}`)
    expect(hasIdentityTicket(now)).toBe(true)
    // Within the last minute it is dropped: the request could arrive after it expired.
    expect(() => identityAuthorization(now + 1_000)).toThrow(AuthError)
    expect(store.getState().github.identityTicket).toBeNull()
    expect(hasIdentityTicket(now)).toBe(false)
  })

  it('throws no-ticket without one', () => {
    history.replaceState(null, '', '/groups')
    expect(() => identityAuthorization()).toThrow(expect.objectContaining({ code: 'no-ticket' }))
  })

  it('is refused (and the ticket dropped) on /, where GTM may load', () => {
    history.replaceState(null, '', '/')
    setTicket(Date.now() + TICKET_TTL_MS)
    expect(() => identityAuthorization()).toThrow(expect.objectContaining({ code: 'gtm-page' }))
    expect(store.getState().github.identityTicket).toBeNull()
  })

  it('is refused once GTM is in the document', () => {
    history.replaceState(null, '', '/')
    expect(loadGtm('GTM-ABC1234')).toBe(true)
    history.replaceState(null, '', '/groups')
    setTicket(Date.now() + TICKET_TTL_MS)
    expect(() => identityAuthorization()).toThrow(expect.objectContaining({ code: 'gtm-page' }))
    expect(hasIdentityTicket()).toBe(false)
  })
})
