import type { AnalyticsEvent } from '@unwrapped/model'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { isSensitiveRoute, loadGtm, resetAnalyticsForTests, track } from './index'

const GTM = 'GTM-ABC1234'
const gtmScripts = () => document.querySelectorAll('script[src*="googletagmanager.com"]')

beforeEach(() => {
  resetAnalyticsForTests()
  history.replaceState(null, '', '/')
})
afterEach(() => {
  vi.restoreAllMocks()
  resetAnalyticsForTests()
})

describe('sensitive routes', () => {
  it.each(['/auth/github', '/settings', '/me', '/me/', '/settings/x'])('%s is sensitive', (p) => {
    expect(isSensitiveRoute(p)).toBe(true)
  })
  it.each(['/', '/story', '/cards', '/merch', '/authors'])('%s is not', (p) => {
    expect(isSensitiveRoute(p)).toBe(false)
  })
})

describe('GTM loader', () => {
  it.each(['/auth/github?code=c&state=s', '/settings', '/me#del=abcdefghij.x'])(
    'never loads on %s',
    (path) => {
      history.replaceState(null, '', path)
      expect(loadGtm(GTM)).toBe(false)
      expect(gtmScripts()).toHaveLength(0)
      expect(window.dataLayer).toBeUndefined()
    },
  )

  it('scrubs code/state from the URL before the script is inserted', () => {
    history.replaceState(null, '', '/story?code=c0de&state=st4te&utm_source=x#top')
    let urlAtInsert = ''
    const append = document.head.appendChild.bind(document.head)
    vi.spyOn(document.head, 'appendChild').mockImplementation((node) => {
      urlAtInsert = location.href
      return append(node)
    })
    expect(loadGtm(GTM)).toBe(true)
    expect(urlAtInsert).not.toMatch(/code=|state=/)
    expect(location.pathname + location.search + location.hash).toBe('/story?utm_source=x#top')
    expect(gtmScripts()).toHaveLength(1)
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
  it('pushes only whitelisted events, reduced to event and card', () => {
    expect(track({ name: 'page_view' })).toBe(true)
    expect(track({ name: 'share_click', card: 'README' })).toBe(true)
    expect(track({ name: 'share_click', card: 'story-time-machine' })).toBe(true)
    const extra = { name: 'share_click', card: 'A', login: 'octo-cat', persona: 'HDMI' }
    expect(track(extra as AnalyticsEvent)).toBe(true)
    expect(track({ name: 'share_click', card: 'story-nope' } as unknown as AnalyticsEvent)).toBe(
      false,
    )
    expect(track({ name: 'login', user: 'x' } as unknown as AnalyticsEvent)).toBe(false)
    expect(track({ name: 'page_view', path: '/me' } as unknown as AnalyticsEvent)).toBe(true)
    expect(window.dataLayer).toEqual([
      { event: 'page_view' },
      { event: 'share_click', card: 'README' },
      { event: 'share_click', card: 'story-time-machine' },
      { event: 'share_click', card: 'A' },
      { event: 'page_view' },
    ])
  })

  it('drops events raised on sensitive routes', () => {
    history.replaceState(null, '', '/settings')
    expect(track({ name: 'page_view' })).toBe(false)
    expect(window.dataLayer).toBeUndefined()
  })
})
