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
  reauthForIdentity,
  startGitHubLogin,
  withIdentityToken,
} from './github'
import { GITHUB_EMAILS, GITHUB_GRAPHQL } from './snapshot'

const TRUSTED = 'https://api.unwrapped.test'
const EVIL = 'https://evil.example'
const TOKEN = 'gho_TOPSECRETtoken1234567890'

function routes(over: Record<string, Route> = {}): Record<string, Route> {
  return {
    'config.json': () => json({ apiBase: TRUSTED, allowedBackends: [TRUSTED] }),
    [`GET ${EVIL}/v1/meta`]: () => json(META_ON),
    [`GET ${TRUSTED}/v1/meta`]: () => json(META_ON),
    [`POST ${TRUSTED}/v1/github/token`]: () =>
      json({ access_token: TOKEN, token_type: 'bearer', scope: 'read:user,user:email' }),
    [`POST ${TRUSTED}/v1/github/revoke`]: () => new Response(null, { status: 204 }),
    [`POST ${GITHUB_GRAPHQL}`]: (_req, body) =>
      json(
        (body as { query: string }).query.includes('UnwrappedSnapshot')
          ? recorded.graphqlSnapshot
          : recorded.graphqlFollowUp,
      ),
    [`GET ${GITHUB_EMAILS}`]: () => json(recorded.restEmails),
    ...over,
  }
}

/** Leave for GitHub, then come back to /auth/github with GitHub's parameters. */
async function roundTrip(opts: { state?: string; purpose?: 'identity' } = {}) {
  let authorizeUrl = ''
  const navigate = (u: string) => {
    authorizeUrl = u
  }
  if (opts.purpose === 'identity') await reauthForIdentity('/me', navigate)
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
    expect(p.get('scope')).toBe('read:user user:email repo')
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

    const gh = store.getState().github
    expect(gh.token).toBeNull()
    expect(gh.status).toBe('ready')
    expect(gh.snapshot?.login).toBe('octo-cat')
    expect(JSON.stringify(store.getState())).not.toContain(TOKEN)
    expect(allStorage()).not.toContain(TOKEN)
    expect(allStorage()).not.toContain('abc123')
    expect(sessionStorage.getItem(STORAGE_KEYS.oauthPending)).toBeNull()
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

describe('identity re-auth (F-WEB-3)', () => {
  it('uses the token once: it leaves memory before the request, then is revoked', async () => {
    const { calls } = mockFetch(routes())
    await initBackend(false)
    await roundTrip({ purpose: 'identity' })
    await expect(completeGitHubLogin()).resolves.toEqual({ purpose: 'identity', returnTo: '/me' })
    expect(store.getState().github.token).toBe(TOKEN)
    expect(allStorage()).not.toContain(TOKEN)
    expect(calls.some((c) => c.url === GITHUB_GRAPHQL)).toBe(false)

    history.replaceState(null, '', '/me')
    let tokenInStoreDuringUse: string | null = 'unset'
    const header = await withIdentityToken((auth) => {
      tokenInStoreDuringUse = store.getState().github.token
      return Promise.resolve(auth)
    })
    expect(header).toBe(`GitHub ${TOKEN}`)
    expect(tokenInStoreDuringUse).toBeNull()
    expect(store.getState().github.token).toBeNull()
    await vi.waitFor(() =>
      expect(calls.filter((c) => c.url.endsWith('/v1/github/revoke'))).toHaveLength(1),
    )
    await expect(withIdentityToken(() => Promise.resolve(1))).rejects.toMatchObject({
      code: 'no-token',
    })
  })

  it('has no idle timer: the token is not revoked by time, only by use or pagehide', async () => {
    mockFetch(routes())
    await initBackend(false)
    await roundTrip({ purpose: 'identity' })
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await completeGitHubLogin()
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each(['/', '/privacy'])('refuses to use the token on %s, where GTM may load', async (path) => {
    const { calls } = mockFetch(routes())
    await initBackend(false)
    await roundTrip({ purpose: 'identity' })
    await completeGitHubLogin()
    history.replaceState(null, '', path)
    const fn = vi.fn(() => Promise.resolve(1))
    await expect(withIdentityToken(fn)).rejects.toMatchObject({ code: 'gtm-page' })
    expect(fn).not.toHaveBeenCalled()
    // the token is revoked rather than left around
    expect(store.getState().github.token).toBeNull()
    await vi.waitFor(() =>
      expect(calls.filter((c) => c.url.endsWith('/v1/github/revoke'))).toHaveLength(1),
    )
  })

  it('refuses to use the token once GTM is in the document', async () => {
    mockFetch(routes())
    await initBackend(false)
    await roundTrip({ purpose: 'identity' })
    const callback = location.pathname + location.search
    history.replaceState(null, '', '/')
    expect(loadGtm('GTM-ABC1234')).toBe(true)
    history.replaceState(null, '', callback)
    await completeGitHubLogin()
    history.replaceState(null, '', '/me')
    const fn = vi.fn(() => Promise.resolve(1))
    await expect(withIdentityToken(fn)).rejects.toMatchObject({ code: 'gtm-page' })
    expect(fn).not.toHaveBeenCalled()
  })

  it.each(['/', '/privacy', '/?x=1'])('refuses an identity login returning to %s', async (path) => {
    mockFetch(routes())
    await initBackend(false)
    const navigate = vi.fn()
    await expect(reauthForIdentity(path, navigate)).rejects.toMatchObject({ code: 'gtm-page' })
    expect(navigate).not.toHaveBeenCalled()
  })
})
