// Which backend to talk to, and whether it may be trusted.
//
// Order: `?api=` (dev builds only) > the /settings choice > deploy-time config.json >
// build-time VITE_API_BASE. A crafted link cannot point a production visitor elsewhere.
//
// T1 F-WEB-1: other pages on sitcon.org can write this origin's localStorage. So only an
// allowlisted base is ever persisted (and a stored non-allowlisted base is ignored); a
// non-allowlisted base is chosen and confirmed for this page lifetime only, in memory, and
// must be confirmed again after a reload. It is never used for GitHub OAuth.

import type { BackendSlice } from '@unwrapped/model'

import { readJson, STORAGE_KEYS, writeJson } from '../data/storage'
import { NO_FEATURES, store, updateSlice } from '../data/store'
import { type ApiClient, call, createApiClient, guardedFetch } from './client'

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

/**
 * Validate a backend URL and reduce it to origin + path (no credentials, query or hash, no
 * trailing slash). Only https, plus http://localhost in dev. Returns null when rejected.
 */
export function normalizeBackendUrl(input: string, dev: boolean): string | null {
  let url: URL
  try {
    url = new URL(input.trim())
  } catch {
    return null
  }
  const local = LOCAL_HOSTS.has(url.hostname)
  if (url.protocol !== 'https:' && !(dev && local && url.protocol === 'http:')) return null
  if (!url.hostname) return null
  const path = url.pathname.replace(/\/+$/, '')
  return `${url.origin}${path}`
}

export interface DeployConfig {
  apiBase: string | null
  allowedBackends: string[]
  /** Optional GTM container id; analytics stays off without it. */
  gtmId: string | null
  /**
   * Story 3.3 call-to-action targets on sitcon.org: the CFP until 2027-01-15, tickets after.
   * Editable at deploy time in config.json (`cfpUrl`, `ticketsUrl`); https only, else the
   * defaults below.
   */
  cfpUrl?: string
  ticketsUrl?: string
  /** Contact address in the privacy statement (`contactEmail`); the default is used when null. */
  contactEmail?: string | null
}

/** Defaults for the CTA links when config.json does not set them (or is not loaded yet). */
export const DEFAULT_CTA_URLS = {
  cfpUrl: 'https://sitcon.org/2027/cfp/',
  ticketsUrl: 'https://sitcon.org/2027/',
} as const

/** An https URL as given, or null. */
function httpsUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null
  } catch {
    return null
  }
}

const PLAIN_EMAIL = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]{1,63}(\.[A-Za-z0-9-]{1,63})+$/

/** A plain address (local@domain.tld, no name part, no spaces), or null. */
export function plainEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const v = value.trim()
  return v.length <= 254 && PLAIN_EMAIL.test(v) ? v : null
}

function parseDeployConfig(raw: unknown, dev: boolean): DeployConfig | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  const apiBase = typeof r.apiBase === 'string' ? normalizeBackendUrl(r.apiBase, dev) : null
  const allowed = Array.isArray(r.allowedBackends) ? r.allowedBackends : []
  const allowedBackends = allowed
    .filter((v): v is string => typeof v === 'string')
    .map((v) => normalizeBackendUrl(v, dev))
    .filter((v): v is string => v !== null)
  const gtmId = typeof r.gtmId === 'string' && /^GTM-[A-Z0-9]{4,12}$/.test(r.gtmId) ? r.gtmId : null
  const cfpUrl = httpsUrl(r.cfpUrl) ?? DEFAULT_CTA_URLS.cfpUrl
  const ticketsUrl = httpsUrl(r.ticketsUrl) ?? DEFAULT_CTA_URLS.ticketsUrl
  const contactEmail = plainEmail(r.contactEmail)
  return { apiBase, allowedBackends, gtmId, cfpUrl, ticketsUrl, contactEmail }
}

/** Where a story 3.3 CTA points: config.json's value, else the default. */
export function ctaUrl(kind: 'cfp' | 'tickets'): string {
  const config = getDeployConfig()
  return kind === 'cfp'
    ? (config?.cfpUrl ?? DEFAULT_CTA_URLS.cfpUrl)
    : (config?.ticketsUrl ?? DEFAULT_CTA_URLS.ticketsUrl)
}

/** Where the privacy statement's notice sends requests when config.json names no address. */
export const DEFAULT_CONTACT_EMAIL = 'contact@sitcon.org'

/** The privacy statement's contact address: config.json's `contactEmail`, else the default. */
export function contactEmail(): string {
  return getDeployConfig()?.contactEmail ?? DEFAULT_CONTACT_EMAIL
}

/** Fetch `{BASE_URL}config.json`, editable on the static host without a rebuild. */
export async function loadDeployConfig(
  dev: boolean = import.meta.env.DEV,
): Promise<DeployConfig | null> {
  const url = new URL(`${import.meta.env.BASE_URL}config.json`, globalThis.location.href)
  try {
    const res = await guardedFetch(5_000)(new Request(url, { cache: 'no-store' }))
    if (!res.ok) return null
    return parseDeployConfig(await res.json(), dev)
  } catch {
    return null
  }
}

/** The /settings base found in localStorage. Any other field (e.g. `confirmed`) is ignored. */
export function readStoredBackend(): string | null {
  const raw = readJson('local', STORAGE_KEYS.backendSetting)
  if (typeof raw !== 'object' || raw === null) return null
  const base = (raw as Record<string, unknown>).base
  return typeof base === 'string' ? base : null
}

export interface BackendSources {
  /** localStorage value; used only when it is allowlisted. */
  stored: string | null
  /** A /settings choice made in this page lifetime (memory), allowlisted or not. */
  chosen: string | null
  config: DeployConfig | null
  build: string | undefined
  /** Value of `?api=`; ignored unless `dev`. */
  devQuery: string | null
  /** Base the user confirmed in this page lifetime (memory only). */
  confirmed: string | null
  dev: boolean
}

/** Allowlisted bases: config.json's allowedBackends plus its apiBase and VITE_API_BASE. */
export function trustedBackends(
  config: DeployConfig | null,
  build: string | undefined,
  dev: boolean,
): Set<string> {
  const trusted = new Set<string>(config?.allowedBackends ?? [])
  for (const v of [config?.apiBase, build]) {
    const n = v ? normalizeBackendUrl(v, dev) : null
    if (n) trusted.add(n)
  }
  return trusted
}

export type BackendSelection = Pick<BackendSlice, 'base' | 'origin' | 'untrusted' | 'confirmed'>

/** Pure resolution of the sources into the backend to use. */
export function resolveBackend(src: BackendSources): BackendSelection {
  const { dev } = src
  const trusted = trustedBackends(src.config, src.build, dev)
  const stored = src.stored ? normalizeBackendUrl(src.stored, dev) : null
  const candidates: [BackendSlice['origin'], string | null | undefined][] = [
    ['dev-query', dev ? src.devQuery : null],
    ['settings', src.chosen],
    ['settings', stored && trusted.has(stored) ? stored : null],
    ['config', src.config?.apiBase],
    ['build', src.build],
  ]
  for (const [origin, value] of candidates) {
    if (!value) continue
    const base = normalizeBackendUrl(value, dev)
    if (!base) continue
    const untrusted = !trusted.has(base)
    const confirmed = untrusted && src.confirmed === base
    return { base, origin, untrusted, confirmed }
  }
  return { base: null, origin: 'build', untrusted: false, confirmed: false }
}

/** True when requests may go to this backend at all. */
export function isBackendUsable(
  b: Pick<BackendSlice, 'base' | 'untrusted' | 'confirmed'>,
): boolean {
  return b.base !== null && (!b.untrusted || b.confirmed)
}

/** GitHub OAuth only through an allow-listed backend that offers it; confirmation is not enough. */
export function canUseGithubLogin(
  b: Pick<BackendSlice, 'base' | 'untrusted' | 'features' | 'githubClientId'>,
): boolean {
  return b.base !== null && !b.untrusted && b.features.github && b.githubClientId !== null
}

// ---------------------------------------------------------------------------
// Runtime wiring

let deployConfig: DeployConfig | null = null
let ready: Promise<void> | null = null
let configReady: Promise<DeployConfig | null> | null = null
let client: { base: string; api: ApiClient } | null = null
/** /settings choice for this page lifetime, and the base the user confirmed. Memory only. */
let chosenBase: string | null = null
let confirmedBase: string | null = null

/** config.json as last loaded (null when missing or invalid). */
export function getDeployConfig(): DeployConfig | null {
  return deployConfig
}

/** Client for the current backend, or null when there is none or it is unconfirmed. */
export function getApi(): ApiClient | null {
  const b = store.getState().backend
  if (!isBackendUsable(b) || b.base === null) return null
  if (client?.base !== b.base) client = { base: b.base, api: createApiClient(b.base) }
  return client.api
}

function devQueryParam(dev: boolean): string | null {
  if (!dev) return null
  return new URLSearchParams(globalThis.location.search).get('api')
}

function apply(selection: BackendSelection): void {
  updateSlice('backend', {
    ...selection,
    status: 'unknown',
    features: NO_FEATURES,
    githubClientId: null,
  })
}

/** GET /v1/meta and store features. Unreachable means offline; the core experience goes on. */
export async function refreshMeta(): Promise<void> {
  const api = getApi()
  if (!api) {
    updateSlice('backend', { status: 'unknown', features: NO_FEATURES, githubClientId: null })
    return
  }
  const base = store.getState().backend.base
  try {
    const meta = await call(api.GET('/v1/meta'))
    if (store.getState().backend.base !== base) return
    updateSlice('backend', {
      status: 'online',
      features: {
        ...NO_FEATURES,
        ...meta.features,
        // A backend that omits the flag, or sends anything but true, has no lookup.
        githubLookup: meta.features.githubLookup === true,
      },
      githubClientId: meta.github_client_id ?? null,
    })
  } catch {
    if (store.getState().backend.base !== base) return
    updateSlice('backend', { status: 'offline', features: NO_FEATURES, githubClientId: null })
  }
}

function sources(dev: boolean): BackendSources {
  return {
    stored: readStoredBackend(),
    chosen: chosenBase,
    config: deployConfig,
    build: import.meta.env.VITE_API_BASE,
    devQuery: devQueryParam(dev),
    confirmed: confirmedBase,
    dev,
  }
}

/** Load config.json, pick the backend, then call /v1/meta. Call once at startup. */
export function initBackend(dev: boolean = import.meta.env.DEV): Promise<void> {
  const loading = loadDeployConfig(dev)
  configReady = loading
  ready = (async () => {
    deployConfig = await loading
    apply(resolveBackend(sources(dev)))
    await refreshMeta()
  })()
  return ready
}

/**
 * Resolves with config.json once it is loaded (before /v1/meta answers), starting
 * initBackend if nobody has.
 */
export async function whenDeployConfigLoaded(): Promise<DeployConfig | null> {
  if (!configReady) void initBackend()
  return (await configReady) ?? null
}

/** Resolves once initBackend has finished (starting it if nobody has). */
export function whenBackendReady(): Promise<void> {
  return ready ?? initBackend()
}

/**
 * Save the /settings choice. Pass null to go back to config.json / build defaults. Returns
 * false when the URL is rejected. An allowlisted base is persisted in localStorage; any other
 * base only for this page lifetime, and it needs confirmBackend() before use.
 */
export async function saveBackendSetting(
  input: string | null,
  dev: boolean = import.meta.env.DEV,
): Promise<boolean> {
  if (input === null) {
    chosenBase = null
    writeJson('local', STORAGE_KEYS.backendSetting, null)
  } else {
    const base = normalizeBackendUrl(input, dev)
    if (!base) return false
    chosenBase = base
    const trusted = trustedBackends(deployConfig, import.meta.env.VITE_API_BASE, dev)
    if (trusted.has(base)) writeJson('local', STORAGE_KEYS.backendSetting, { base })
  }
  apply(resolveBackend(sources(dev)))
  await refreshMeta()
  return true
}

/**
 * The user confirmed the current non-allowlisted base in the C1 dialog. Kept in memory only:
 * a reload asks again, and nothing another page writes to storage can stand in for it.
 */
export async function confirmBackend(dev: boolean = import.meta.env.DEV): Promise<void> {
  const b = store.getState().backend
  if (!b.base || !b.untrusted) return
  confirmedBase = b.base
  apply(resolveBackend(sources(dev)))
  await refreshMeta()
}

/** Test hook: forget page-lifetime choices, as a reload would. */
export function resetBackendForTests(): void {
  chosenBase = null
  confirmedBase = null
  client = null
  ready = null
  configReady = null
  deployConfig = null
}

/** Is a host check pending? C1 shows the dialog when this is true. */
export function needsBackendConfirmation(
  b: Pick<BackendSlice, 'base' | 'untrusted' | 'confirmed'>,
): boolean {
  return b.base !== null && b.untrusted && !b.confirmed
}
