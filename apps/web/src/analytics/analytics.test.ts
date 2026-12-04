import type { AnalyticsEvent } from '@unwrapped/model'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { initBackend, resetBackendForTests } from '../api/backend'
import { json, META_ON, mockFetch } from '../api/mock-backend.test-helper'
import { initialState, store, updateSlice } from '../data/store'
import {
  gtmLoaded,
  isGtmRoute,
  loadGtm,
  resetAnalyticsForTests,
  track,
  type TrackedEvent,
} from './index'

const GTM = 'GTM-ABC1234'
const API = 'https://api.unwrapped.test'
const gtmScripts = () => document.querySelectorAll('script[src*="googletagmanager.com"]')

/** Every route outside the allowlist that the app has (plus look-alikes). */
const NON_GTM = [
  '/story',
  '/cards',
  '/me',
  '/groups/orbit-lavender-42',
  '/wall',
  '/quiz',
  '/start',
  '/auth/github',
  '/settings',
  '/admin',
  '/privacy-policy',
  '/privacy/x',
]

beforeEach(() => {
  resetAnalyticsForTests()
  resetBackendForTests()
  store.setState(initialState())
  history.replaceState(null, '', '/')
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  resetAnalyticsForTests()
})

describe('GTM allowlist', () => {
  it.each(['/', '/privacy', '/privacy/'])('%s is a GTM route', (p) => {
    expect(isGtmRoute(p)).toBe(true)
  })
  it.each(NON_GTM)('%s is not', (p) => {
    expect(isGtmRoute(p)).toBe(false)
  })
})

describe('GTM loader', () => {
  it.each(NON_GTM)('never loads on %s', (path) => {
    history.replaceState(null, '', path)
    expect(loadGtm(GTM)).toBe(false)
    expect(gtmScripts()).toHaveLength(0)
    expect(window.dataLayer).toBeUndefined()
  })

  it('never loads while the page holds personal data, even on /', () => {
    updateSlice('payload', { raw: 'SC42:x' })
    expect(loadGtm(GTM)).toBe(false)
    expect(gtmScripts()).toHaveLength(0)
  })

  it('scrubs code/state from the URL before the script is inserted', () => {
    history.replaceState(null, '', '/?code=c0de&state=st4te&utm_source=x#top')
    let urlAtInsert = ''
    const append = document.head.appendChild.bind(document.head)
    vi.spyOn(document.head, 'appendChild').mockImplementation((node) => {
      urlAtInsert = location.href
      return append(node)
    })
    expect(loadGtm(GTM)).toBe(true)
    expect(urlAtInsert).not.toMatch(/code=|state=/)
    expect(location.pathname + location.search + location.hash).toBe('/?utm_source=x#top')
    expect(gtmScripts()).toHaveLength(1)
    expect(gtmLoaded()).toBe(true)
    expect(loadGtm(GTM)).toBe(true)
    expect(gtmScripts()).toHaveLength(1)
  })

  it('needs a well-formed container id', () => {
    expect(loadGtm(null)).toBe(false)
    expect(loadGtm('"><script>')).toBe(false)
    expect(gtmScripts()).toHaveLength(0)
  })
})

describe('track', () => {
  async function online() {
    const m = mockFetch({
      'config.json': () => json({ apiBase: API, allowedBackends: [API] }),
      [`GET ${API}/v1/meta`]: () => json(META_ON),
      [`POST ${API}/v1/events`]: () => new Response(null, { status: 204 }),
    })
    await initBackend(false)
    return m
  }

  it('page_view goes to the dataLayer on / and /privacy only', () => {
    expect(track({ name: 'page_view' })).toBe(true)
    history.replaceState(null, '', '/privacy')
    expect(track({ name: 'page_view' })).toBe(true)
    expect(window.dataLayer).toEqual([{ event: 'page_view' }, { event: 'page_view' }])
  })

  it.each(NON_GTM)('the dataLayer receives nothing on %s', async (path) => {
    await online()
    history.replaceState(null, '', path)
    for (const e of [
      { name: 'page_view' },
      { name: 'share_click', card: 'A' },
      { name: 'card_download', card: 'README' },
    ] as TrackedEvent[]) {
      track(e)
    }
    expect(window.dataLayer).toBeUndefined()
  })

  it('share_click and card_download go to POST /v1/events as {name, card} only', async () => {
    const { calls } = await online()
    history.replaceState(null, '', '/cards')
    expect(track({ name: 'share_click', card: 'README' })).toBe(true)
    expect(track({ name: 'card_download', card: 'story-time-machine' })).toBe(true)
    const extra = { name: 'share_click', card: 'A', login: 'octo-cat', persona: 'HDMI' }
    expect(track(extra as AnalyticsEvent)).toBe(true)
    expect(track({ name: 'share_click', card: 'story-nope' } as unknown as AnalyticsEvent)).toBe(
      false,
    )
    expect(track({ name: 'login', user: 'x' } as unknown as AnalyticsEvent)).toBe(false)
    await vi.waitFor(() =>
      expect(calls.filter((c) => c.url === `${API}/v1/events`)).toHaveLength(3),
    )
    const events = calls.filter((c) => c.url === `${API}/v1/events`)
    expect(events.map((c) => c.body)).toEqual([
      { name: 'share_click', card: 'readme' },
      { name: 'card_download', card: 'story-time-machine' },
      { name: 'share_click', card: 'a' },
    ])
    for (const c of events) expect(c).toMatchObject({ credentials: 'omit', keepalive: true })
    expect(window.dataLayer).toBeUndefined()
  })

  it('is fire-and-forget: returns at once and fails silently', async () => {
    let release: (r: Response) => void = () => undefined
    await online()
    mockFetch({ [`POST ${API}/v1/events`]: () => new Promise<Response>((r) => (release = r)) })
    expect(track({ name: 'share_click', card: 'B' })).toBe(true)
    release(new Response('{}', { status: 500 }))
    mockFetch({ [`POST ${API}/v1/events`]: () => Promise.reject(new TypeError('offline')) })
    expect(track({ name: 'share_click', card: 'C' })).toBe(true)
    await new Promise((r) => setTimeout(r, 10))
  })

  it('sends nothing when there is no usable backend', () => {
    expect(track({ name: 'share_click', card: 'A' })).toBe(false)
  })
})
