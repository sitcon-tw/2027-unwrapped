import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import full from '../../../../packages/model/fixtures/full/github.json'
import { initBackend, resetBackendForTests } from '../api/backend'
import { json, META_ON, mockFetch, type Route } from '../api/mock-backend.test-helper'
import { initialState, store } from '../data/store'
import {
  canContinue,
  cleanLogin,
  commandLogin,
  identityStore,
  LOGIN_STORAGE_KEY,
  LOOKUP_DEBOUNCE_MS,
  resetIdentityForTests,
  setLogin,
  setNoGithub,
  useLoginLookup,
} from './identity'

const API = 'https://api.unwrapped.test'
const LOOKUP = `GET ${API}/v1/github/users/`
const BODY = { ...full, login: 'octo-cat', name: 'Octo Cat' }
const META_LOOKUP = { ...META_ON, features: { ...META_ON.features, githubLookup: true } }

function backend(meta: unknown, lookup: Route) {
  return mockFetch({
    'config.json': () => json({ apiBase: API, allowedBackends: [API] }),
    [`GET ${API}/v1/meta`]: () => json(meta),
    [LOOKUP]: lookup,
  })
}

/** Type a login, let the debounce and the request run, and return the lookup status. */
async function lookUp(login: string) {
  const hook = renderHook(() => useLoginLookup())
  act(() => setLogin(login))
  await act(async () => {
    await vi.advanceTimersByTimeAsync(LOOKUP_DEBOUNCE_MS + 10)
  })
  await act(async () => {
    await vi.runAllTimersAsync()
  })
  hook.unmount()
  return identityStore.getState().status
}

beforeEach(() => {
  sessionStorage.clear()
  store.setState(initialState())
  resetBackendForTests()
  resetIdentityForTests()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  sessionStorage.clear()
})

describe('login field', () => {
  it('cleans what people paste around a login', () => {
    expect(cleanLogin('  @octo-cat ')).toBe('octo-cat')
    expect(cleanLogin('https://github.com/octo-cat?tab=repositories')).toBe('octo-cat')
    expect(cleanLogin('github.com/octo-cat/')).toBe('octo-cat')
  })

  it('marks invalid logins at once and blocks the next step', () => {
    setLogin('octo cat')
    expect(identityStore.getState().status).toBe('invalid')
    expect(canContinue(identityStore.getState())).toBe(false)
    expect(commandLogin()).toBeNull()
    setLogin('')
    expect(identityStore.getState().status).toBe('idle')
    expect(canContinue(identityStore.getState())).toBe(false)
  })

  it('keeps a valid login for the session, and only a valid one', () => {
    setLogin('octo-cat')
    expect(sessionStorage.getItem(LOGIN_STORAGE_KEY)).toBe('octo-cat')
    setLogin('octo cat')
    expect(sessionStorage.getItem(LOGIN_STORAGE_KEY)).toBeNull()
    setLogin('Octo-Cat')
    resetIdentityForTests()
    expect(identityStore.getState().login).toBe('Octo-Cat')
  })

  it('lets people without GitHub go on, with no login in the command', () => {
    setLogin('octo-cat')
    setNoGithub(true)
    expect(canContinue(identityStore.getState())).toBe(true)
    expect(commandLogin()).toBeNull()
    setNoGithub(false)
    expect(commandLogin()).toBe('octo-cat')
  })
})

describe('lookup states', () => {
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }))

  it('ok: the snapshot lands in memory for the stories', async () => {
    const { calls } = backend(META_LOOKUP, () => json(BODY))
    void initBackend(false)
    expect(await lookUp('octo-cat')).toBe('ok')
    expect(store.getState().github.snapshot?.login).toBe('octo-cat')
    expect(store.getState().github.status).toBe('ready')
    expect(calls.filter((c) => c.url.includes('/github/users/'))).toHaveLength(1)
    expect(commandLogin()).toBe('octo-cat')
    expect(canContinue(identityStore.getState())).toBe(true)
  })

  it("ok: GitHub's spelling of the login replaces what was typed", async () => {
    backend(META_LOOKUP, () => json({ ...BODY, login: 'Octo-Cat' }))
    void initBackend(false)
    expect(await lookUp('octo-cat')).toBe('ok')
    expect(identityStore.getState().login).toBe('Octo-Cat')
    expect(commandLogin()).toBe('Octo-Cat')
    expect(sessionStorage.getItem(LOGIN_STORAGE_KEY)).toBe('Octo-Cat')
  })

  it('502 (GitHub failed upstream) is unavailable too', async () => {
    backend(META_LOOKUP, () => json({ type: 'about:blank', title: 'x', status: 502 }, 502))
    void initBackend(false)
    expect(await lookUp('octo-cat')).toBe('unavailable')
    expect(canContinue(identityStore.getState())).toBe(true)
  })

  it('debounces: only the last login typed is looked up', async () => {
    const { calls } = backend(META_LOOKUP, () => json(BODY))
    void initBackend(false)
    const hook = renderHook(() => useLoginLookup())
    for (const partial of ['o', 'oc', 'oct', 'octo-cat']) {
      act(() => setLogin(partial))
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100)
      })
    }
    await act(async () => {
      await vi.runAllTimersAsync()
    })
    hook.unmount()
    const asked = calls.filter((c) => c.url.includes('/github/users/')).map((c) => c.url)
    expect(asked).toEqual([`${API}/v1/github/users/octo-cat/snapshot?year=2026`])
  })

  it('404: not found, and the next step stays closed', async () => {
    backend(META_LOOKUP, () => json({ type: 'about:blank', title: 'x', status: 404 }, 404))
    void initBackend(false)
    expect(await lookUp('nobody-here')).toBe('not-found')
    expect(canContinue(identityStore.getState())).toBe(false)
    expect(commandLogin()).toBeNull()
    expect(store.getState().github.snapshot).toBeNull()
  })

  it.each([429, 503])('%i: unavailable, and the person may go on with the login', async (code) => {
    backend(META_LOOKUP, () =>
      json({ type: 'about:blank', title: 'x', status: code }, code, 'application/problem+json'),
    )
    void initBackend(false)
    expect(await lookUp('octo-cat')).toBe('unavailable')
    expect(canContinue(identityStore.getState())).toBe(true)
    expect(commandLogin()).toBe('octo-cat')
    expect(store.getState().github.snapshot).toBeNull()
  })

  it('feature off: no request, the login still goes into the command', async () => {
    const { calls } = backend(META_ON, () => json(BODY))
    void initBackend(false)
    expect(await lookUp('octo-cat')).toBe('off')
    expect(calls.some((c) => c.url.includes('/github/users/'))).toBe(false)
    expect(canContinue(identityStore.getState())).toBe(true)
    expect(commandLogin()).toBe('octo-cat')
  })

  it('a meta flag that is not literally true counts as off', async () => {
    backend({ ...META_ON, features: { ...META_ON.features, githubLookup: 'yes' } }, () =>
      json(BODY),
    )
    void initBackend(false)
    expect(await lookUp('octo-cat')).toBe('off')
  })

  it('changing the login forgets the other person', async () => {
    backend(META_LOOKUP, () => json(BODY))
    void initBackend(false)
    expect(await lookUp('octo-cat')).toBe('ok')
    act(() => setLogin('someone-else'))
    expect(store.getState().github.snapshot).toBeNull()
  })
})
