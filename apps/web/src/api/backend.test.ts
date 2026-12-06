import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { initialState, store } from '../data/store'
import { STORAGE_KEYS } from '../data/storage'
import {
  type BackendSources,
  confirmBackend,
  contactEmail,
  DEFAULT_CONTACT_EMAIL,
  loadDeployConfig,
  getApi,
  initBackend,
  needsBackendConfirmation,
  normalizeBackendUrl,
  plainEmail,
  resetBackendForTests,
  resolveBackend,
  saveBackendSetting,
} from './backend'
import { json, META_ON, mockFetch } from './mock-backend.test-helper'

const TRUSTED = 'https://api.unwrapped.test'
const EVIL = 'https://evil.example'

function src(over: Partial<BackendSources> = {}): BackendSources {
  return {
    stored: null,
    chosen: null,
    config: null,
    build: undefined,
    devQuery: null,
    confirmed: null,
    dev: false,
    ...over,
  }
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  store.setState(initialState())
  resetBackendForTests()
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
    const all = src({ stored: 'https://alt.test', config, build: 'https://build.test' })
    expect(resolveBackend(all)).toMatchObject({ base: 'https://alt.test', origin: 'settings' })
    expect(resolveBackend({ ...all, stored: null })).toMatchObject({
      base: TRUSTED,
      origin: 'config',
      untrusted: false,
    })
    expect(resolveBackend({ ...all, stored: null, config: null })).toMatchObject({
      base: 'https://build.test',
      origin: 'build',
      untrusted: false,
    })
    expect(resolveBackend(src())).toMatchObject({ base: null })
  })

  it('a page-lifetime choice beats the stored one', () => {
    const s = src({ stored: 'https://alt.test', chosen: EVIL, config })
    expect(resolveBackend(s)).toMatchObject({ base: EVIL, origin: 'settings', untrusted: true })
  })

  it('ignores a stored base that is not allowlisted', () => {
    expect(resolveBackend(src({ stored: EVIL, config }))).toMatchObject({
      base: TRUSTED,
      origin: 'config',
    })
    expect(resolveBackend(src({ stored: 'http://plain.test', config }))).toMatchObject({
      base: TRUSTED,
    })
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

  it('confirms an untrusted base only by a matching in-memory confirmation', () => {
    const s = src({ config, chosen: EVIL })
    expect(resolveBackend(s)).toMatchObject({ base: EVIL, untrusted: true, confirmed: false })
    expect(resolveBackend({ ...s, confirmed: EVIL })).toMatchObject({ confirmed: true })
    expect(resolveBackend({ ...s, confirmed: 'https://other.test' }).confirmed).toBe(false)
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
    expect(sessionStorage.length + localStorage.length).toBe(0)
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

  it('persists an allowlisted /settings choice, and only the base', async () => {
    mockFetch({
      'config.json': () =>
        json({ apiBase: TRUSTED, allowedBackends: [TRUSTED, 'https://alt.test'] }),
      'GET https://alt.test/v1/meta': () => json(META_ON),
    })
    await initBackend(false)
    expect(await saveBackendSetting('ftp://nope', false)).toBe(false)
    expect(await saveBackendSetting('https://alt.test/', false)).toBe(true)
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.backendSetting)!)).toEqual({
      base: 'https://alt.test',
    })
    expect(store.getState().backend).toMatchObject({
      base: 'https://alt.test',
      origin: 'settings',
      untrusted: false,
      status: 'online',
    })
    // survives a reload
    resetBackendForTests()
    store.setState(initialState())
    await initBackend(false)
    expect(store.getState().backend).toMatchObject({ base: 'https://alt.test', origin: 'settings' })
  })

  it('keeps a non-allowlisted choice and its confirmation in memory only (F-WEB-1)', async () => {
    const { calls } = mockFetch({
      'config.json': () => json({ apiBase: TRUSTED, allowedBackends: [TRUSTED] }),
      [`GET ${TRUSTED}/v1/meta`]: () => json(META_ON),
      [`GET ${EVIL}/v1/meta`]: () => json(META_ON),
    })
    await initBackend(false)
    expect(await saveBackendSetting(`${EVIL}/`, false)).toBe(true)
    expect(store.getState().backend).toMatchObject({
      base: EVIL,
      origin: 'settings',
      untrusted: true,
      confirmed: false,
      status: 'unknown',
    })
    expect(calls.some((c) => c.url.startsWith(EVIL))).toBe(false)
    await confirmBackend(false)
    expect(store.getState().backend).toMatchObject({ confirmed: true, status: 'online' })
    expect(localStorage.length + sessionStorage.length).toBe(0)

    // A reload forgets both the choice and the confirmation.
    resetBackendForTests()
    store.setState(initialState())
    await initBackend(false)
    expect(store.getState().backend).toMatchObject({ base: TRUSTED, origin: 'config' })
  })

  it('a pre-seeded localStorage record with confirmed:true has no effect (F-WEB-1)', async () => {
    localStorage.setItem(
      STORAGE_KEYS.backendSetting,
      JSON.stringify({ base: EVIL, confirmed: true }),
    )
    const { calls } = mockFetch({
      'config.json': () => json({ apiBase: TRUSTED, allowedBackends: [TRUSTED] }),
      [`GET ${TRUSTED}/v1/meta`]: () => json(META_ON),
      [`GET ${EVIL}/v1/meta`]: () => json(META_ON),
    })
    await initBackend(false)
    const b = store.getState().backend
    expect(b).toMatchObject({ base: TRUSTED, origin: 'config', untrusted: false })
    expect(needsBackendConfirmation(b)).toBe(false)
    expect(calls.some((c) => c.url.startsWith(EVIL))).toBe(false)

    // Even if the user then picks that host, the stored flag does not count as confirmation.
    await saveBackendSetting(EVIL, false)
    expect(needsBackendConfirmation(store.getState().backend)).toBe(true)
    expect(getApi()).toBeNull()
    expect(calls.some((c) => c.url.startsWith(EVIL))).toBe(false)
  })
})

describe('contactEmail (config.json)', () => {
  it('accepts a plain address and rejects anything else', () => {
    expect(plainEmail('contact@sitcon.org')).toBe('contact@sitcon.org')
    expect(plainEmail('  a.b+c@mail.example.tw ')).toBe('a.b+c@mail.example.tw')
    for (const bad of [
      'SITCON <contact@sitcon.org>',
      'contact@sitcon',
      'javascript:alert(1)@x.y',
      'a b@sitcon.org',
      'mailto:contact@sitcon.org',
      '',
      42,
      null,
    ]) {
      expect(plainEmail(bad)).toBeNull()
    }
  })

  it('is read from config.json, and null when unset or invalid', async () => {
    mockFetch({ 'config.json': () => json({ contactEmail: 'contact@sitcon.org' }) })
    expect((await loadDeployConfig())?.contactEmail).toBe('contact@sitcon.org')
    mockFetch({ 'config.json': () => json({ contactEmail: '<b>x</b>@y.z' }) })
    expect((await loadDeployConfig())?.contactEmail).toBeNull()
    mockFetch({ 'config.json': () => json({}) })
    expect((await loadDeployConfig())?.contactEmail).toBeNull()
  })

  it('contactEmail() follows the loaded config, with a default before and without it', async () => {
    mockFetch({
      'config.json': () => json({ apiBase: TRUSTED, contactEmail: 'hi@sitcon.org' }),
      [`GET ${TRUSTED}/v1/meta`]: () => json(META_ON),
    })
    expect(contactEmail()).toBe(DEFAULT_CONTACT_EMAIL)
    await initBackend(false)
    expect(contactEmail()).toBe('hi@sitcon.org')
  })
})
