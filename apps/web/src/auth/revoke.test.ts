import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { initBackend, resetBackendForTests } from '../api/backend'
import { allStorage, json, META_ON, mockFetch, type Route } from '../api/mock-backend.test-helper'
import { initialState, store } from '../data/store'
import recorded from './fixtures/github-recorded.json'
import { completeGitHubLogin, startGitHubLogin } from './github'
import { holdToken, liveTokenCount, REVOKE_BACKOFF_MS, revokeToken } from './revoke'
import { GITHUB_EMAILS, GITHUB_GRAPHQL } from './snapshot'

const API = 'https://api.unwrapped.test'
const REVOKE = `${API}/v1/github/revoke`
const TOKEN = 'gho_REVOKEMEtoken0123456789'

const ok = () => new Response(null, { status: 204 })
const status =
  (code: number, headers: Record<string, string> = {}) =>
  () =>
    new Response('{}', { status: code, headers })

/** Revoke route answering from a script, then 204. */
function scripted(...answers: Route[]): Route {
  let i = 0
  return (req, body) => (answers[i++] ?? ok)(req, body)
}

function revokeCalls(calls: { url: string }[]) {
  return calls.filter((c) => c.url === REVOKE)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  localStorage.clear()
  sessionStorage.clear()
  store.setState(initialState())
  resetBackendForTests()
  history.replaceState(null, '', '/')
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('revokeToken (F-WEB-4)', () => {
  it('sends a keepalive request without cookies', async () => {
    const { calls } = mockFetch({ [`POST ${REVOKE}`]: ok })
    await expect(revokeToken(TOKEN, API)).resolves.toBe(true)
    const [c] = revokeCalls(calls)
    expect(c).toMatchObject({
      keepalive: true,
      credentials: 'omit',
      contentType: 'text/plain;charset=UTF-8',
      body: { token: TOKEN },
    })
    expect(liveTokenCount()).toBe(0)
  })

  it.each([
    ['429', status(429)],
    ['503', status(503)],
    ['a network error', () => Promise.reject(new TypeError('offline'))],
  ])('retries after %s with backoff, then succeeds', async (_label, failure) => {
    const { calls } = mockFetch({ [`POST ${REVOKE}`]: scripted(failure, failure) })
    const done = revokeToken(TOKEN, API)
    await vi.advanceTimersByTimeAsync(0)
    expect(revokeCalls(calls)).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(REVOKE_BACKOFF_MS[0] - 1)
    expect(revokeCalls(calls)).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(revokeCalls(calls)).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(REVOKE_BACKOFF_MS[1])
    await expect(done).resolves.toBe(true)
    expect(revokeCalls(calls)).toHaveLength(3)
  })

  it('gives up after 3 retries', async () => {
    const { calls } = mockFetch({ [`POST ${REVOKE}`]: status(500) })
    const done = revokeToken(TOKEN, API)
    await vi.advanceTimersByTimeAsync(30_000)
    await expect(done).resolves.toBe(false)
    expect(revokeCalls(calls)).toHaveLength(4)
    expect(liveTokenCount()).toBe(0)
  })

  it('honours Retry-After on 429', async () => {
    const { calls } = mockFetch({
      [`POST ${REVOKE}`]: scripted(status(429, { 'retry-after': '3' })),
    })
    const done = revokeToken(TOKEN, API)
    await vi.advanceTimersByTimeAsync(2_999)
    expect(revokeCalls(calls)).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1)
    await expect(done).resolves.toBe(true)
    expect(revokeCalls(calls)).toHaveLength(2)
  })

  it('does not retry a non-retryable answer (400, 404 feature off)', async () => {
    const { calls } = mockFetch({ [`POST ${REVOKE}`]: status(404) })
    await expect(revokeToken(TOKEN, API)).resolves.toBe(false)
    expect(revokeCalls(calls)).toHaveLength(1)
  })

  it('fires one keepalive attempt on pagehide while a revoke is still pending', async () => {
    const { calls } = mockFetch({ [`POST ${REVOKE}`]: scripted(status(503)) })
    const done = revokeToken(TOKEN, API)
    await vi.advanceTimersByTimeAsync(0)
    expect(revokeCalls(calls)).toHaveLength(1)
    window.dispatchEvent(new Event('pagehide'))
    window.dispatchEvent(new Event('pagehide'))
    await vi.advanceTimersByTimeAsync(0)
    expect(revokeCalls(calls)).toHaveLength(2)
    expect(revokeCalls(calls)[1]).toMatchObject({ keepalive: true, body: { token: TOKEN } })
    await vi.advanceTimersByTimeAsync(REVOKE_BACKOFF_MS[0])
    await expect(done).resolves.toBe(true)
  })

  it('revokes a held, still unused token on pagehide', async () => {
    const { calls } = mockFetch({ [`POST ${REVOKE}`]: ok })
    holdToken('gho_heldidentity', API)
    window.dispatchEvent(new Event('pagehide'))
    await vi.advanceTimersByTimeAsync(0)
    expect(revokeCalls(calls)).toMatchObject([
      { keepalive: true, body: { token: 'gho_heldidentity' } },
    ])
    await revokeToken('gho_heldidentity', API)
    expect(liveTokenCount()).toBe(0)
  })

  it('sends nothing on pagehide when no token is live', async () => {
    const { calls } = mockFetch({ [`POST ${REVOKE}`]: ok })
    await revokeToken(TOKEN, API)
    window.dispatchEvent(new Event('pagehide'))
    await vi.advanceTimersByTimeAsync(0)
    expect(revokeCalls(calls)).toHaveLength(1)
  })
})

describe('login flow revoke', () => {
  it('resolves as soon as the snapshot is stored while revoke retries a 429 in the background', async () => {
    const { calls } = mockFetch({
      'config.json': () => json({ apiBase: API, allowedBackends: [API] }),
      [`GET ${API}/v1/meta`]: () => json(META_ON),
      [`POST ${API}/v1/github/token`]: () => json({ access_token: TOKEN, token_type: 'bearer' }),
      [`POST ${REVOKE}`]: scripted(status(429)),
      [`POST ${GITHUB_GRAPHQL}`]: (_req, body) =>
        json(
          (body as { query: string }).query.includes('UnwrappedSnapshot')
            ? recorded.graphqlSnapshot
            : recorded.graphqlFollowUp,
        ),
      [`GET ${GITHUB_EMAILS}`]: () => json(recorded.restEmails),
    })
    await initBackend(false)
    let authorize = ''
    await startGitHubLogin({ navigate: (u) => (authorize = u) })
    const state = new URL(authorize).searchParams.get('state')!
    history.replaceState(null, '', `/auth/github?code=c&state=${state}`)
    const done = completeGitHubLogin()
    // Resolves without waiting for any backoff: no timer has advanced yet.
    await expect(done).resolves.toMatchObject({ purpose: 'snapshot' })
    expect(store.getState().github).toMatchObject({ token: null, status: 'ready' })
    await vi.advanceTimersByTimeAsync(0)
    expect(revokeCalls(calls)).toHaveLength(1)
    // still retrying in the background, token held only by revoke.ts
    expect(liveTokenCount()).toBe(1)
    await vi.advanceTimersByTimeAsync(REVOKE_BACKOFF_MS[0])
    expect(revokeCalls(calls)).toHaveLength(2)
    expect(liveTokenCount()).toBe(0)
    expect(allStorage()).not.toContain(TOKEN)
  })
})
