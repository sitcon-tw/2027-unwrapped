// Analytics (PLAN-impl §2.5, revised after T1).
//
// - GTM loads ONLY on / and /privacy (an allowlist), never while the page holds personal data
//   in memory, and the URL is scrubbed first. page_view is the only thing it ever receives.
// - Once GTM is in a document it cannot be removed, so leaving / or /privacy for any other
//   route after it loaded must be a full page load (see app/startup.ts).
// - share_click and card_download go to our own POST /v1/events as {name, card}:
//   fire-and-forget, never blocking the UI, failing silently.

import { type AnalyticsEvent, type CardKind, STORY_IDS, type StoryId } from '@unwrapped/model'

import { getApi } from '../api/backend'
import { hasSensitiveUrl, scrubSensitiveUrl } from '../auth/scrub'
import { holdsPersonalData } from '../data/store'

/** App paths where GTM may load. Everything else never sees it. */
export const GTM_ROUTES: ReadonlySet<string> = new Set(['/', '/privacy'])

type DataLayerEntry = Record<string, unknown>

declare global {
  interface Window {
    dataLayer?: DataLayerEntry[]
  }
}

/** Path relative to the app base, without a trailing slash ("/" for the home page). */
function appPath(pathname: string): string {
  const base = import.meta.env.BASE_URL
  const rel =
    base !== '/' && pathname.startsWith(base) ? `/${pathname.slice(base.length)}` : pathname
  const trimmed = rel.replace(/\/+$/, '')
  return trimmed === '' ? '/' : trimmed
}

/** True only on / and /privacy. */
export function isGtmRoute(pathname: string = globalThis.location.pathname): boolean {
  return GTM_ROUTES.has(appPath(pathname))
}

const CARDS = new Set<string>(['A', 'B', 'C', 'README', 'GROUP', 'LEAK'] satisfies CardKind[])
const STORY_CARDS = new Set<string>(STORY_IDS.map((id) => `story-${id}`))

/** First-party counted events: card or story-frame shared or downloaded. */
export type CountedEvent =
  | Extract<AnalyticsEvent, { name: 'share_click' }>
  | { name: 'card_download'; card: CardKind | `story-${StoryId}` }

export type TrackedEvent = AnalyticsEvent | CountedEvent

/** `{name, card}` for POST /v1/events, card lower-cased to the contract's pattern; or null. */
export function toEventBody(
  event: TrackedEvent,
): { name: 'share_click' | 'card_download'; card: string } | null {
  const e = event as { name?: unknown; card?: unknown }
  if (e.name !== 'share_click' && e.name !== 'card_download') return null
  if (typeof e.card !== 'string' || !(CARDS.has(e.card) || STORY_CARDS.has(e.card))) return null
  return { name: e.name, card: e.card.toLowerCase() }
}

/**
 * Record an allowed event. page_view goes to the dataLayer only on a GTM route of a page that
 * holds no personal data; share_click / card_download go to POST /v1/events. Everything else
 * is dropped. Returns whether something was sent; never throws, never waits.
 */
export function track(event: TrackedEvent): boolean {
  const name = (event as { name?: unknown }).name
  if (name === 'page_view') {
    if (!isGtmRoute() || holdsPersonalData()) return false
    ;(window.dataLayer ??= []).push({ event: 'page_view' })
    return true
  }
  const body = toEventBody(event)
  const api = body ? getApi() : null
  if (!body || !api) return false
  try {
    api.POST('/v1/events', { body, keepalive: true }).then(
      () => undefined,
      () => undefined,
    )
  } catch {
    return false
  }
  return true
}

const GTM_ID = /^GTM-[A-Z0-9]{4,12}$/
let loaded = false

/** True once GTM was inserted into this document (it stays until a full page load). */
export function gtmLoaded(): boolean {
  return loaded
}

/**
 * Insert GTM once, only on / or /privacy, only while the page holds no personal data, and
 * only after the URL was scrubbed. Call on startup and after each navigation.
 */
export function loadGtm(containerId: string | null): boolean {
  if (loaded) return true
  if (!containerId || !GTM_ID.test(containerId)) return false
  if (!isGtmRoute() || holdsPersonalData()) return false
  scrubSensitiveUrl()
  if (hasSensitiveUrl()) return false
  ;(window.dataLayer ??= []).push({ 'gtm.start': Date.now(), event: 'gtm.js' })
  const script = document.createElement('script')
  script.async = true
  script.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(containerId)}`
  document.head.appendChild(script)
  loaded = true
  return true
}

/** Test hook. */
export function resetAnalyticsForTests(): void {
  loaded = false
  delete window.dataLayer
  document.querySelectorAll('script[src*="googletagmanager.com"]').forEach((s) => s.remove())
}
