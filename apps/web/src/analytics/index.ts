// Analytics: a whitelist in front of GTM.
//
// - Only AnalyticsEvent values reach window.dataLayer, reduced to `event` and `card`.
// - GTM never loads on /auth, /settings or /me, and events raised there are dropped.
// - The URL is scrubbed (OAuth code/state, delete-link hash) before GTM's script is inserted.

import { type AnalyticsEvent, STORY_IDS } from '@unwrapped/model'

import { hasSensitiveUrl, scrubSensitiveUrl } from '../auth/scrub'

const CARD_KINDS = new Set<string>(['A', 'B', 'C', 'README', 'GROUP', 'LEAK'])
const STORY_CARDS = new Set<string>(STORY_IDS.map((id) => `story-${id}`))

/** First path segments where GTM must never run. */
export const SENSITIVE_SEGMENTS = new Set(['auth', 'settings', 'me'])

type DataLayerEntry = Record<string, unknown>

declare global {
  interface Window {
    dataLayer?: DataLayerEntry[]
  }
}

/** Path relative to the app base, e.g. "/auth/github" for "/2027/unwrapped/auth/github". */
function appPath(pathname: string): string {
  const base = import.meta.env.BASE_URL
  if (base !== '/' && pathname.startsWith(base)) return `/${pathname.slice(base.length)}`
  return pathname
}

/** True on /auth, /settings, /me and anything under them. */
export function isSensitiveRoute(pathname: string = globalThis.location.pathname): boolean {
  const first =
    appPath(pathname)
      .split('/')
      .find((s) => s !== '') ?? ''
  return SENSITIVE_SEGMENTS.has(first)
}

/** Returns the dataLayer entry for an allowed event, or null. Runtime check: callers may be untyped. */
export function toDataLayerEntry(event: AnalyticsEvent): DataLayerEntry | null {
  const e = event as { name?: unknown; card?: unknown }
  if (e.name === 'page_view') return { event: 'page_view' }
  if (
    e.name === 'share_click' &&
    typeof e.card === 'string' &&
    (CARD_KINDS.has(e.card) || STORY_CARDS.has(e.card))
  ) {
    return { event: 'share_click', card: e.card }
  }
  return null
}

/** Send a whitelisted event. Anything else, or anything on a sensitive route, is dropped. */
export function track(event: AnalyticsEvent): boolean {
  if (isSensitiveRoute()) return false
  const entry = toDataLayerEntry(event)
  if (!entry) return false
  ;(window.dataLayer ??= []).push(entry)
  return true
}

const GTM_ID = /^GTM-[A-Z0-9]{4,12}$/
let gtmLoaded = false

/**
 * Insert GTM once, unless the current route is sensitive. Scrubs the URL first. Call on
 * startup and after each navigation; it is a no-op once loaded.
 */
export function loadGtm(containerId: string | null): boolean {
  if (gtmLoaded) return true
  if (!containerId || !GTM_ID.test(containerId)) return false
  if (isSensitiveRoute()) return false
  scrubSensitiveUrl()
  if (hasSensitiveUrl()) return false
  ;(window.dataLayer ??= []).push({ 'gtm.start': Date.now(), event: 'gtm.js' })
  const script = document.createElement('script')
  script.async = true
  script.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(containerId)}`
  document.head.appendChild(script)
  gtmLoaded = true
  return true
}

/** Test hook. */
export function resetAnalyticsForTests(): void {
  gtmLoaded = false
  delete window.dataLayer
  document.querySelectorAll('script[src*="googletagmanager.com"]').forEach((s) => s.remove())
}
