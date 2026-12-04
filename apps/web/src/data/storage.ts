// Thin, failure-tolerant wrappers around Web Storage. Private mode, quota errors and
// disabled storage must never break the core experience.
//
// Rule: localStorage holds only the backend choice. Everything personal goes to
// sessionStorage, and the GitHub token goes nowhere (sitcon.org shares one origin).

/** Every key this app writes, so tests can scan them all. */
export const STORAGE_KEYS = {
  /** localStorage: `{ base, confirmed }` chosen on /settings. */
  backendSetting: 'unwrapped.backend',
  /** sessionStorage: confirmation for an untrusted base that did not come from /settings. */
  backendConfirmed: 'unwrapped.backend.confirmed',
  /** sessionStorage: PKCE verifier, state and backend while GitHub is open. */
  oauthPending: 'unwrapped.oauth',
  /** sessionStorage: upload records with delete links. */
  uploads: 'unwrapped.uploads',
  /** sessionStorage: the raw SC42 string, only when the user allowed it. */
  payloadRaw: 'unwrapped.payload',
  /** sessionStorage: "1" when the user declined the twin story this session. */
  twinDeclined: 'unwrapped.twin.declined',
} as const

type Area = 'local' | 'session'

function area(kind: Area): Storage | null {
  try {
    return kind === 'local' ? globalThis.localStorage : globalThis.sessionStorage
  } catch {
    return null
  }
}

export function readItem(kind: Area, key: string): string | null {
  try {
    return area(kind)?.getItem(key) ?? null
  } catch {
    return null
  }
}

export function writeItem(kind: Area, key: string, value: string | null): void {
  try {
    const s = area(kind)
    if (value === null) s?.removeItem(key)
    else s?.setItem(key, value)
  } catch {
    // Quota or disabled storage: the value just does not survive a reload.
  }
}

export function readJson(kind: Area, key: string): unknown {
  const raw = readItem(kind, key)
  if (raw === null) return null
  try {
    return JSON.parse(raw) as unknown
  } catch {
    return null
  }
}

export function writeJson(kind: Area, key: string, value: unknown): void {
  writeItem(kind, key, value === null ? null : JSON.stringify(value))
}
