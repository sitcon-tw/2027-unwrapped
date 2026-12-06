// Thin, failure-tolerant wrappers around Web Storage. Private mode, quota errors and
// disabled storage must never break the core experience.
//
// Policy (PLAN-impl §2.5, T1 F-WEB-1/2): every script on sitcon.org, GTM tags included, can
// read this origin's storage. So Web Storage holds no sensitive value: delete tokens, upload
// records, the SC42 string, twin credentials, identity tokens and confirmations of a
// non-allowlisted backend live in memory only. The keys below are the only ones written.

/** Every key this app writes, so tests can scan them all. */
export const STORAGE_KEYS = {
  /** localStorage: `{ base }` chosen on /settings, written only for an allowlisted base. */
  backendSetting: 'unwrapped.backend',
  /**
   * sessionStorage: PKCE verifier, state and backend while GitHub is open. It must survive
   * the redirect; it is removed as soon as /auth/github reads it.
   */
  oauthPending: 'unwrapped.oauth',
  /** localStorage: `'off'` when the stories' music is muted; absent when it plays. */
  music: 'unwrapped.music',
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
