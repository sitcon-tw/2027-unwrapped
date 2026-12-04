import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { gtmLoaded, resetAnalyticsForTests } from '../analytics'
import { resetBackendForTests, whenDeployConfigLoaded } from '../api/backend'
import { json, type MockCall, mockFetch } from '../api/mock-backend.test-helper'
import { initialState, store } from '../data/store'
import { router } from './router'
import { startApp } from './startup'

const GTM = 'GTM-TEST123'
const gtmScripts = () => document.querySelectorAll('script[src*="googletagmanager.com"]')
const pageViews = () => (window.dataLayer ?? []).filter((e) => e.event === 'page_view')
const referrer = () =>
  document.querySelector<HTMLMetaElement>('meta[name="referrer"]')?.content ?? null

const NON_GTM = [
  '/auth/github?code=abc&state=xyz',
  '/settings',
  '/me',
  '/story',
  '/cards',
  '/groups',
  '/wall',
  '/quiz',
  '/start',
]

let stop: (() => void) | null = null
let hardNavigate = vi.fn<(href: string) => void>()

let calls: MockCall[] = []
const landings = () =>
  calls.filter((c) => c.url === 'https://api.test/v1/events').map((c) => c.body)

async function boot(path: string, gtmId: string | null = GTM) {
  ;({ calls } = mockFetch({
    'config.json': () =>
      json({
        apiBase: 'https://api.test',
        allowedBackends: ['https://api.test'],
        ...(gtmId ? { gtmId } : {}),
      }),
    'GET https://api.test/v1/meta': () => Promise.reject(new TypeError('offline')),
    'POST https://api.test/v1/events': () => new Response(null, { status: 204 }),
  }))
  history.replaceState(null, '', path)
  router.history.replace(path)
  stop = startApp(router, { hardNavigate })
  await router.load()
  await whenDeployConfigLoaded()
  await new Promise((r) => setTimeout(r, 0))
}

beforeEach(() => {
  resetAnalyticsForTests()
  resetBackendForTests()
  localStorage.clear()
  sessionStorage.clear()
  store.setState(initialState())
  hardNavigate = vi.fn<(href: string) => void>()
  document.querySelector('meta[name="referrer"]')?.remove()
})
afterEach(() => {
  stop?.()
  stop = null
  vi.unstubAllGlobals()
  resetAnalyticsForTests()
})

describe('startApp, opt-in GTM mode (gtmId set)', () => {
  it.each(NON_GTM)('does not load GTM or touch the dataLayer on %s', async (path) => {
    await boot(path)
    expect(gtmScripts()).toHaveLength(0)
    expect(window.dataLayer).toBeUndefined()
    if (path.startsWith('/auth')) {
      // Left for C1's completeGitHubLogin(): startup does not touch the callback.
      expect(location.search).toBe('?code=abc&state=xyz')
    }
  })

  it.each(['/', '/privacy'])('loads GTM and counts a page view on %s', async (path) => {
    await boot(path)
    expect(gtmScripts()).toHaveLength(1)
    expect(pageViews()).toHaveLength(1)
  })

  it('leaving a GTM page for another route is a full page load, never a pushState', async () => {
    await boot('/')
    const before = window.dataLayer!.length
    await router.navigate({ to: '/story' })
    expect(hardNavigate).toHaveBeenCalledWith(`${location.origin}/story`)
    expect(location.pathname).toBe('/')
    expect(window.dataLayer).toHaveLength(before)
    // between GTM routes it stays a normal SPA navigation
    await router.navigate({ to: '/privacy' })
    expect(location.pathname).toBe('/privacy')
    expect(pageViews()).toHaveLength(2)
    expect(hardNavigate).toHaveBeenCalledTimes(1)
  })

  it('back/forward onto a non-GTM route after GTM loaded reloads at once', async () => {
    await boot('/quiz')
    await router.navigate({ to: '/' })
    expect(gtmLoaded()).toBe(true)
    const before = window.dataLayer!.length
    router.history.back()
    await vi.waitFor(() => expect(hardNavigate).toHaveBeenCalledWith(`${location.origin}/quiz`))
    expect(window.dataLayer).toHaveLength(before)
  })

  it('without GTM, navigation stays in-app and GTM loads on the first allowed page', async () => {
    await boot('/me')
    await router.navigate({ to: '/quiz' })
    expect(hardNavigate).not.toHaveBeenCalled()
    expect(gtmScripts()).toHaveLength(0)
    await router.navigate({ to: '/' })
    expect(gtmLoaded()).toBe(true)
    expect(pageViews()).toHaveLength(1)
  })

  it('does not load GTM on / while the page holds year data', async () => {
    await boot('/story')
    store.setState({ payload: { ...store.getState().payload, raw: 'SC42:x' } })
    await router.navigate({ to: '/' })
    expect(gtmScripts()).toHaveLength(0)
    expect(window.dataLayer).toBeUndefined()
  })

  it('sets no-referrer on /auth/github and the site policy elsewhere (F-WEB-5)', async () => {
    await boot('/auth/github?code=abc&state=xyz')
    expect(referrer()).toBe('no-referrer')
    await router.navigate({ to: '/quiz' })
    expect(referrer()).toBe('strict-origin-when-cross-origin')
  })

  it('hydrates the backend from config.json and restores nothing from storage', async () => {
    sessionStorage.setItem('unwrapped.uploads', '[{"id":"x"}]')
    await boot('/start')
    await vi.waitFor(() => expect(store.getState().backend.status).toBe('offline'))
    expect(store.getState().backend.base).toBe('https://api.test')
    expect(store.getState().uploads.items).toEqual([])
  })
})

describe('startApp, default: no gtmId', () => {
  it('runs no GTM code and leaves router history unpatched', async () => {
    const push = router.history.push
    const replace = router.history.replace
    const listen = vi.spyOn(window, 'addEventListener')
    await boot('/?utm_content=card-a', null)
    expect(router.history.push).toBe(push)
    expect(router.history.replace).toBe(replace)
    expect(listen.mock.calls.some(([type]) => type === 'popstate')).toBe(false)
    expect(gtmScripts()).toHaveLength(0)
    expect(gtmLoaded()).toBe(false)
    expect(window.dataLayer).toBeUndefined()
    // landing -> start stays a smooth in-app navigation
    await router.navigate({ to: '/start' })
    expect(location.pathname).toBe('/start')
    expect(hardNavigate).not.toHaveBeenCalled()
    await router.navigate({ to: '/' })
    expect(window.dataLayer).toBeUndefined()
    listen.mockRestore()
  })

  it('sends landing once with the arriving utm_content, sanitised', async () => {
    await boot('/?utm_content=Card-README&utm_source=threads', null)
    await vi.waitFor(() => expect(landings()).toEqual([{ name: 'landing', card: 'card-readme' }]))
    await router.navigate({ to: '/quiz' })
    await router.navigate({ to: '/' })
    await new Promise((r) => setTimeout(r, 10))
    expect(landings()).toHaveLength(1)
  })

  it('sends landing as direct without a usable utm_content', async () => {
    await boot('/?utm_content=%3Cbad%3E', null)
    await vi.waitFor(() => expect(landings()).toEqual([{ name: 'landing', card: 'direct' }]))
  })

  it('sends landing only once `/` is reached', async () => {
    await boot('/story', null)
    await new Promise((r) => setTimeout(r, 10))
    expect(landings()).toEqual([])
    await router.navigate({ to: '/' })
    await vi.waitFor(() => expect(landings()).toEqual([{ name: 'landing', card: 'direct' }]))
  })
})

describe('landing with GTM mode', () => {
  it('reads utm_content before GTM scrubs the URL', async () => {
    await boot('/?code=c&state=s&utm_content=card-b', GTM)
    expect(location.search).toBe('?utm_content=card-b')
    await vi.waitFor(() => expect(landings()).toEqual([{ name: 'landing', card: 'card-b' }]))
    expect(pageViews()).toHaveLength(1)
  })
})
