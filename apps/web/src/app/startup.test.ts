import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { resetAnalyticsForTests } from '../analytics'
import { whenDeployConfigLoaded } from '../api/backend'
import { json, mockFetch } from '../api/mock-backend.test-helper'
import { initialState, store } from '../data/store'
import { router } from './router'
import { startApp } from './startup'

const GTM = 'GTM-TEST123'
const gtmScripts = () => document.querySelectorAll('script[src*="googletagmanager.com"]')
const pageViews = () => (window.dataLayer ?? []).filter((e) => e.event === 'page_view')

let stop: (() => void) | null = null

async function boot(path: string) {
  mockFetch({
    'config.json': () =>
      json({ apiBase: 'https://api.test', allowedBackends: ['https://api.test'], gtmId: GTM }),
    'GET https://api.test/v1/meta': () => Promise.reject(new TypeError('offline')),
  })
  history.replaceState(null, '', path)
  router.history.replace(path)
  stop = startApp(router)
  await router.load()
  await whenDeployConfigLoaded()
  await new Promise((r) => setTimeout(r, 0))
}

beforeEach(() => {
  resetAnalyticsForTests()
  localStorage.clear()
  sessionStorage.clear()
  store.setState(initialState())
})
afterEach(() => {
  stop?.()
  stop = null
  vi.unstubAllGlobals()
  resetAnalyticsForTests()
})

describe('startApp', () => {
  it.each(['/auth/github?code=abc&state=xyz', '/settings', '/me'])(
    'does not load GTM or count a page view on %s',
    async (path) => {
      await boot(path)
      expect(gtmScripts()).toHaveLength(0)
      expect(window.dataLayer).toBeUndefined()
      if (path.startsWith('/auth')) {
        // Left for C1's completeGitHubLogin(): startup does not touch the callback.
        expect(location.search).toBe('?code=abc&state=xyz')
      }
    },
  )

  it('loads GTM and counts page views on other routes', async () => {
    await boot('/')
    expect(gtmScripts()).toHaveLength(1)
    expect(pageViews()).toHaveLength(1)
    await router.navigate({ to: '/settings' })
    expect(pageViews()).toHaveLength(1)
    await router.navigate({ to: '/quiz' })
    expect(pageViews()).toHaveLength(2)
    expect(gtmScripts()).toHaveLength(1)
  })

  it('loads GTM on the first allowed page after landing on a sensitive one', async () => {
    await boot('/me')
    expect(gtmScripts()).toHaveLength(0)
    await router.navigate({ to: '/' })
    expect(gtmScripts()).toHaveLength(1)
    expect(pageViews()).toHaveLength(1)
  })

  it('hydrates the backend from config.json', async () => {
    await boot('/')
    await vi.waitFor(() => expect(store.getState().backend.status).toBe('offline'))
    expect(store.getState().backend.base).toBe('https://api.test')
  })
})
