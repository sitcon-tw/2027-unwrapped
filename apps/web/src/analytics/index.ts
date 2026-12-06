// Analytics (PLAN-impl §2.5, revised after T1; coordinator decision 2026-12-05).
//
// Default: NO GTM. Campaign measurement uses only our first-party counter POST /v1/events,
// which receives `{name, card}` for landing, cta_click, share_click and card_download:
// fire-and-forget, never blocking the UI, failing silently, sent as a CORS simple request
// (keepalive, text/plain JSON body). Conversions after a CTA are measured by sitcon.org's
// own GTM on its own pages, through the UTM parameters withUtm() adds.
//
// Opt-in GTM mode (config.json `gtmId`): GTM loads ONLY on / (home; privacy is a sheet on it), never while the
// page holds personal data in memory, and after the URL was scrubbed; it only ever receives
// page_view. Its cost: GTM cannot be removed from a document, so once it loaded, leaving
// / for any other route is a full page load (app/startup.ts). That breaks the
// smooth landing -> start transition, which is why the mode is off by default.

import type { AnalyticsEvent, CardKind, CtaKind } from '@unwrapped/model'
import { STORY_IDS } from '@unwrapped/model'

import { getApi } from '../api/backend'
import { TEXT_JSON_HEADERS } from '../api/client'
import { hasSensitiveUrl, scrubSensitiveUrl } from '../auth/scrub'
import { sessionHoldsFlowData } from '../data/storage'
import { holdsPersonalData } from '../data/store'

/** App paths where GTM may load (opt-in mode). Everything else never sees it. */
export const GTM_ROUTES: ReadonlySet<string> = new Set(['/'])

type DataLayerEntry = Record<string, unknown>

declare global {
  interface Window {
    dataLayer?: DataLayerEntry[]
  }
}

/** Path relative to the app base, without a trailing slash ("/" for the home page). */
export function appPath(pathname: string): string {
  const base = import.meta.env.BASE_URL
  const rel =
    base !== '/' && pathname.startsWith(base) ? `/${pathname.slice(base.length)}` : pathname
  const trimmed = rel.replace(/\/+$/, '')
  return trimmed === '' ? '/' : trimmed
}

/** True only on /. */
export function isGtmRoute(pathname: string = globalThis.location.pathname): boolean {
  return GTM_ROUTES.has(appPath(pathname))
}

const CARDS = new Set<string>(['A', 'B', 'C', 'README', 'GROUP', 'LEAK'] satisfies CardKind[])
const STORY_CARDS = new Set<string>(STORY_IDS.map((id) => `story-${id}`))
const CTAS = new Set<string>(['cfp', 'tickets'] satisfies CtaKind[])
/** EventIn.card in the contract. */
const EVENT_CARD = /^[a-z0-9-]{1,40}$/

type CountedName = 'share_click' | 'card_download' | 'landing' | 'cta_click'

/** `{name, card}` for POST /v1/events, card lower-cased to the contract's pattern; or null. */
export function toEventBody(event: AnalyticsEvent): { name: CountedName; card: string } | null {
  const e = event as { name?: unknown; card?: unknown }
  if (typeof e.card !== 'string') return null
  switch (e.name) {
    case 'share_click':
    case 'card_download':
      return CARDS.has(e.card) || STORY_CARDS.has(e.card)
        ? { name: e.name, card: e.card.toLowerCase() }
        : null
    case 'landing':
      return EVENT_CARD.test(e.card) ? { name: 'landing', card: e.card } : null
    case 'cta_click':
      return CTAS.has(e.card) ? { name: 'cta_click', card: e.card } : null
    default:
      return null
  }
}

/**
 * Record an allowed event. page_view goes to the dataLayer only on a GTM route of a page that
 * holds no personal data (and is pointless unless GTM is opted in); the others go to POST
 * /v1/events. Everything else is dropped. Returns whether something was sent; never throws,
 * never waits.
 */
export function track(event: AnalyticsEvent): boolean {
  const name = (event as { name?: unknown }).name
  if (name === 'page_view') {
    if (!isGtmRoute() || watchesPersonalData()) return false
    ;(window.dataLayer ??= []).push({ event: 'page_view' })
    return true
  }
  const body = toEventBody(event)
  const api = body ? getApi() : null
  if (!body || !api) return false
  try {
    api.POST('/v1/events', { body, keepalive: true, headers: TEXT_JSON_HEADERS }).then(
      () => undefined,
      () => undefined,
    )
  } catch {
    return false
  }
  return true
}

// ---------------------------------------------------------------------------
// Campaign helpers

/** utm_content of `search` as a counter card: lower-cased, `[a-z0-9-]{1,40}`, else `direct`. */
/** Card kinds the server counts as `card-<kind>` landings (crates/api events `CARD_KINDS`). */
const LANDING_CARD_KINDS: readonly string[] = ['a', 'b', 'c', 'leak', 'group', 'readme']

/**
 * The landing `card` value for an arriving URL: `card-<kind>` or `story-<id>` when the link
 * came from one of our shares, otherwise `direct`. Mirrors the server allowlist (D3-7), so an
 * unknown `utm_content` is counted as `direct` instead of being rejected.
 */
export function landingCard(search: string): string {
  const raw = new URLSearchParams(search).get('utm_content')
  const value = raw?.trim().toLowerCase() ?? ''
  if (value.startsWith('card-') && LANDING_CARD_KINDS.includes(value.slice(5))) return value
  if (value.startsWith('story-') && (STORY_IDS as readonly string[]).includes(value.slice(6)))
    return value
  return 'direct'
}

let landingSent = false

/**
 * Send `landing` once per page lifetime. Pass the search string of the arriving URL, read
 * before any scrub. Later calls do nothing.
 */
export function trackLanding(search: string): boolean {
  if (landingSent) return false
  landingSent = true
  return track({ name: 'landing', card: landingCard(search) })
}

/** Count a click on a CTA link to sitcon.org (CFP or tickets). */
export function trackCta(kind: CtaKind): boolean {
  return track({ name: 'cta_click', card: kind })
}

export interface UtmParams {
  source: string
  medium: string
  content: string
}

/**
 * `url` with utm_source, utm_medium and utm_content set (replacing any already there), for CTA
 * links to sitcon.org. Only http(s) URLs; anything else is returned unchanged.
 */
export function withUtm(url: string, utm: UtmParams): string {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return url
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return url
  u.searchParams.set('utm_source', utm.source)
  u.searchParams.set('utm_medium', utm.medium)
  u.searchParams.set('utm_content', utm.content)
  return u.href
}

// ---------------------------------------------------------------------------
// Opt-in GTM

/** Personal data in memory, or flow data in sessionStorage that GTM tags could read. */
function watchesPersonalData(): boolean {
  return holdsPersonalData() || sessionHoldsFlowData()
}

const GTM_ID = /^GTM-[A-Z0-9]{4,12}$/
let loaded = false

/** True once GTM was inserted into this document (it stays until a full page load). */
export function gtmLoaded(): boolean {
  return loaded
}

/**
 * Insert GTM once, only on /, only while neither memory nor this tab's sessionStorage holds
 * personal or flow data, and only after the URL was scrubbed. Call on startup and after each
 * navigation.
 */
export function loadGtm(containerId: string | null): boolean {
  if (loaded) return true
  if (!containerId || !GTM_ID.test(containerId)) return false
  if (!isGtmRoute() || watchesPersonalData()) return false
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
  landingSent = false
  delete window.dataLayer
  document.querySelectorAll('script[src*="googletagmanager.com"]').forEach((s) => s.remove())
}
