// Which backend to talk to, and whether it may be trusted.
//
// Order: the /settings choice (localStorage) > deploy-time config.json > build-time
// VITE_API_BASE. `?api=` is honoured only in a dev build so a crafted link cannot point a
// production visitor at someone else's server. A base outside the allow-list needs an explicit
// confirmation before any request, and is never used for GitHub OAuth.

import type { BackendSlice } from '@unwrapped/model'

import { readItem, readJson, STORAGE_KEYS, writeItem, writeJson } from '../data/storage'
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
  return { apiBase, allowedBackends, gtmId }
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

/** What /settings saved. `confirmed` is the user's answer to the untrusted-host dialog. */
export interface BackendSetting {
  base: string
  confirmed: boolean
}

export function readBackendSetting(): BackendSetting | null {
  const raw = readJson('local', STORAGE_KEYS.backendSetting)
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  if (typeof r.base !== 'string') return null
  return { base: r.base, confirmed: r.confirmed === true }
}

export interface BackendSources {
  settings: BackendSetting | null
  config: DeployConfig | null
  build: string | undefined
  /** Value of `?api=`; ignored unless `dev`. */
  devQuery: string | null
  /** sessionStorage confirmation for a non-settings untrusted base. */
  sessionConfirmed: string | null
  dev: boolean
}

export type BackendSelection = Pick<BackendSlice, 'base' | 'origin' | 'untrusted' | 'confirmed'>

/** Pure resolution of the sources into the backend to use. */
export function resolveBackend(src: BackendSources): BackendSelection {
  const { dev } = src
  const candidates: [BackendSlice['origin'], string | null | undefined][] = [
    ['dev-query', dev ? src.devQuery : null],
    ['settings', src.settings?.base],
    ['config', src.config?.apiBase],
    ['build', src.build],
  ]
  const trusted = new Set<string>(src.config?.allowedBackends ?? [])
  for (const v of [src.config?.apiBase, src.build]) {
    const n = v ? normalizeBackendUrl(v, dev) : null
    if (n) trusted.add(n)
  }
  for (const [origin, value] of candidates) {
    if (!value) continue
    const base = normalizeBackendUrl(value, dev)
    if (!base) continue
    const untrusted = !trusted.has(base)
    const confirmed =
      untrusted &&
      (origin === 'settings'
        ? src.settings?.confirmed === true && normalizeBackendUrl(src.settings.base, dev) === base
        : src.sessionConfirmed === base)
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
      features: { ...NO_FEATURES, ...meta.features },
      githubClientId: meta.github_client_id ?? null,
    })
  } catch {
    if (store.getState().backend.base !== base) return
    updateSlice('backend', { status: 'offline', features: NO_FEATURES, githubClientId: null })
  }
}

function sources(dev: boolean): BackendSources {
  return {
    settings: readBackendSetting(),
    config: deployConfig,
    build: import.meta.env.VITE_API_BASE,
    devQuery: devQueryParam(dev),
    sessionConfirmed: readItem('session', STORAGE_KEYS.backendConfirmed),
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
 * false when the URL is rejected. `confirmed` is the answer to the untrusted-host dialog.
 */
export async function saveBackendSetting(
  input: string | null,
  confirmed = false,
  dev: boolean = import.meta.env.DEV,
): Promise<boolean> {
  if (input === null) {
    writeJson('local', STORAGE_KEYS.backendSetting, null)
  } else {
    const base = normalizeBackendUrl(input, dev)
    if (!base) return false
    writeJson('local', STORAGE_KEYS.backendSetting, { base, confirmed } satisfies BackendSetting)
  }
  apply(resolveBackend(sources(dev)))
  await refreshMeta()
  return true
}

/** Record the user's confirmation of the current untrusted base (for the C1 dialog). */
export async function confirmBackend(dev: boolean = import.meta.env.DEV): Promise<void> {
  const b = store.getState().backend
  if (!b.base || !b.untrusted) return
  if (b.origin === 'settings') {
    writeJson('local', STORAGE_KEYS.backendSetting, { base: b.base, confirmed: true })
  } else {
    writeItem('session', STORAGE_KEYS.backendConfirmed, b.base)
  }
  apply(resolveBackend(sources(dev)))
  await refreshMeta()
}

/** Is a host check pending? C1 shows the dialog when this is true. */
export function needsBackendConfirmation(
  b: Pick<BackendSlice, 'base' | 'untrusted' | 'confirmed'>,
): boolean {
  return b.base !== null && b.untrusted && !b.confirmed
}
