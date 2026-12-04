import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { initialState, store } from '../data/store'
import { STORAGE_KEYS } from '../data/storage'
import {
  type BackendSources,
  confirmBackend,
  getApi,
  initBackend,
  needsBackendConfirmation,
  normalizeBackendUrl,
  resolveBackend,
  saveBackendSetting,
} from './backend'
import { json, META_ON, mockFetch } from './mock-backend.test-helper'

const TRUSTED = 'https://api.unwrapped.test'
const EVIL = 'https://evil.example'

function src(over: Partial<BackendSources> = {}): BackendSources {
  return {
    settings: null,
    config: null,
    build: undefined,
    devQuery: null,
    sessionConfirmed: null,
    dev: false,
    ...over,
  }
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  store.setState(initialState())
  history.replaceState(null, '', '/')
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('normalizeBackendUrl', () => {
  it('keeps origin + path and drops credentials, query, hash and trailing slash', () => {
    expect(normalizeBackendUrl('https://u:p@api.test/base/?x=1#h', false)).toBe(
      'https://api.test/base',
    )
    expect(normalizeBackendUrl('https://api.test/', false)).toBe('https://api.test')
  })
  it('accepts only https, plus http localhost in dev', () => {
    expect(normalizeBackendUrl('http://api.test', true)).toBeNull()
    expect(normalizeBackendUrl('http://localhost:8080', false)).toBeNull()
    expect(normalizeBackendUrl('http://localhost:8080', true)).toBe('http://localhost:8080')
    expect(normalizeBackendUrl('http://127.0.0.1:8080/', true)).toBe('http://127.0.0.1:8080')
    expect(normalizeBackendUrl('javascript:alert(1)', true)).toBeNull()
    expect(normalizeBackendUrl('not a url', true)).toBeNull()
  })
})

describe('resolveBackend priority', () => {
  const config = { apiBase: TRUSTED, allowedBackends: [TRUSTED, 'https://alt.test'], gtmId: null }

  it('settings > config.json > VITE_API_BASE', () => {
    const all = src({
      settings: { base: 'https://alt.test', confirmed: false },
      config,
      build: 'https://build.test',
    })
    expect(resolveBackend(all)).toMatchObject({ base: 'https://alt.test', origin: 'settings' })
    expect(resolveBackend({ ...all, settings: null })).toMatchObject({
      base: TRUSTED,
      origin: 'config',
      untrusted: false,
    })
    expect(resolveBackend({ ...all, settings: null, config: null })).toMatchObject({
      base: 'https://build.test',
      origin: 'build',
      untrusted: false,
    })
    expect(resolveBackend(src())).toMatchObject({ base: null })
  })

  it('skips an invalid higher-priority value', () => {
    const s = src({ settings: { base: 'http://plain.test', confirmed: true }, config })
    expect(resolveBackend(s)).toMatchObject({ base: TRUSTED, origin: 'config' })
  })

  it('ignores ?api= unless dev', () => {
    const s = src({ config, devQuery: 'https://dev.test' })
    expect(resolveBackend(s)).toMatchObject({ base: TRUSTED, origin: 'config' })
    expect(resolveBackend({ ...s, dev: true })).toMatchObject({
      base: 'https://dev.test',
      origin: 'dev-query',
      untrusted: true,
      confirmed: false,
    })
  })

  it('marks a base outside allowedBackends untrusted; confirmed only by a matching record', () => {
    const s = src({ config, settings: { base: EVIL, confirmed: false } })
    expect(resolveBackend(s)).toMatchObject({ base: EVIL, untrusted: true, confirmed: false })
    const ok = resolveBackend({ ...s, settings: { base: EVIL, confirmed: true } })
    expect(ok).toMatchObject({ untrusted: true, confirmed: true })
    const dq = src({ config, dev: true, devQuery: EVIL, sessionConfirmed: 'https://other.test' })
    expect(resolveBackend(dq).confirmed).toBe(false)
  })
})

describe('initBackend', () => {
  it('ignores ?api= in a production build (import.meta.env.DEV false)', async () => {
    vi.stubEnv('DEV', false)
    history.replaceState(null, '', `/?api=${encodeURIComponent(EVIL)}`)
    const { calls } = mockFetch({
      'config.json': () => json({ apiBase: TRUSTED, allowedBackends: [TRUSTED] }),
      [`GET ${TRUSTED}/v1/meta`]: () => json(META_ON),
    })
    await initBackend()
    expect(store.getState().backend).toMatchObject({ base: TRUSTED, origin: 'config' })
    expect(calls.some((c) => c.url.startsWith(EVIL))).toBe(false)
  })

  it('honours ?api= in dev, but only after confirmation', async () => {
    history.replaceState(null, '', `/?api=${encodeURIComponent(EVIL)}`)
    const { calls } = mockFetch({
      'config.json': () => json({ apiBase: TRUSTED, allowedBackends: [TRUSTED] }),
      [`GET ${EVIL}/v1/meta`]: () => json(META_ON),
    })
    await initBackend(true)
    const b = store.getState().backend
    expect(b).toMatchObject({ base: EVIL, origin: 'dev-query', untrusted: true, confirmed: false })
    expect(needsBackendConfirmation(b)).toBe(true)
    expect(getApi()).toBeNull()
    expect(calls.some((c) => c.url.startsWith(EVIL))).toBe(false)

    await confirmBackend(true)
    expect(sessionStorage.getItem(STORAGE_KEYS.backendConfirmed)).toBe(EVIL)
    expect(store.getState().backend).toMatchObject({ confirmed: true, status: 'online' })
    expect(calls.filter((c) => c.url === `${EVIL}/v1/meta`)).toHaveLength(1)
  })

  it('stores /v1/meta features, and every call omits credentials', async () => {
    const { calls } = mockFetch({
      'config.json': () => json({ apiBase: TRUSTED, allowedBackends: [TRUSTED] }),
      [`GET ${TRUSTED}/v1/meta`]: () =>
        json({ ...META_ON, features: { ...META_ON.features, twins: false } }),
    })
    await initBackend(false)
    expect(store.getState().backend).toMatchObject({
      status: 'online',
      githubClientId: 'Iv1.testclient',
      features: { twins: false, github: true },
    })
    const meta = calls.find((c) => c.url.endsWith('/v1/meta'))!
    expect(meta.credentials).toBe('omit')
    expect(meta.mode).toBe('cors')
  })

  it('marks the backend offline when /v1/meta is unreachable', async () => {
    mockFetch({ 'config.json': () => json({ apiBase: TRUSTED, allowedBackends: [TRUSTED] }) })
    await initBackend(false)
    expect(store.getState().backend).toMatchObject({
      base: TRUSTED,
      status: 'offline',
      features: { cards: false, github: false },
    })
  })

  it('falls back to VITE_API_BASE when config.json is missing', async () => {
    vi.stubEnv('VITE_API_BASE', TRUSTED)
    mockFetch({
      'config.json': () => new Response('nope', { status: 404 }),
      [`GET ${TRUSTED}/v1/meta`]: () => json(META_ON),
    })
    await initBackend(false)
    expect(store.getState().backend).toMatchObject({
      base: TRUSTED,
      origin: 'build',
      untrusted: false,
      status: 'online',
    })
  })

  it('a /settings choice wins and needs confirmation when untrusted', async () => {
    mockFetch({
      'config.json': () => json({ apiBase: TRUSTED, allowedBackends: [TRUSTED] }),
      [`GET ${EVIL}/v1/meta`]: () => json(META_ON),
    })
    await initBackend(false)
    expect(await saveBackendSetting('ftp://nope', false, false)).toBe(false)
    expect(await saveBackendSetting(`${EVIL}/`, false, false)).toBe(true)
    expect(store.getState().backend).toMatchObject({
      base: EVIL,
      origin: 'settings',
      status: 'unknown',
    })
    await confirmBackend(false)
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.backendSetting)!)).toEqual({
      base: EVIL,
      confirmed: true,
    })
    expect(store.getState().backend).toMatchObject({ confirmed: true, status: 'online' })
  })
})
