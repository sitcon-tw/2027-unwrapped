// Thin, failure-tolerant wrappers around Web Storage. Private mode, quota errors and
// disabled storage must never break the core experience.
//
// Policy (PLAN-impl §2.5, T1 F-WEB-1/2): every script on sitcon.org, GTM tags included, can
// read this origin's storage. So Web Storage holds no sensitive value: delete tokens, upload
// records, the SC42 string, twin credentials, identity tokens and confirmations of a
// non-allowlisted backend live in memory only. The keys below are the only ones written; the
// session ones also keep GTM from loading (sessionHoldsFlowData), since a tab that has started
// the flow is no longer one GTM may watch.

/** Every key this app writes, so tests can scan them all. */
export const STORAGE_KEYS = {
  /** localStorage: `{ base }` chosen on /settings, written only for an allowlisted base. */
  backendSetting: 'unwrapped.backend',
  /**
   * sessionStorage: PKCE verifier, state and backend while GitHub is open. It must survive
   * the redirect; it is removed as soon as /auth/github reads it.
   */
  oauthPending: 'unwrapped.oauth',
  /** sessionStorage: the GitHub login typed in place of signing in (flow/identity.ts). */
  githubLogin: 'unwrapped:github-login',
  /** sessionStorage: the agent picked for the prompt (flow/agents.ts). */
  agentPick: 'unwrapped:agent',
  /**
   * sessionStorage: which parts of the year the person chose (GitHub, coding agent, web AI), how
   * for the web AI, and which web AI (flow/scope.ts). It must survive the GitHub sign-in's
   * redirect. Choices only, never data.
   */
  scopes: 'unwrapped:scopes',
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

/** sessionStorage keys that mean this tab has started the year-in-review flow. */
const FLOW_SESSION_KEYS = [
  STORAGE_KEYS.oauthPending,
  STORAGE_KEYS.githubLogin,
  STORAGE_KEYS.agentPick,
  STORAGE_KEYS.scopes,
] as const

/**
 * True when this tab's sessionStorage holds anything the flow wrote (a typed login, an OAuth
 * round trip in progress, an agent pick). GTM must not load then: its tags can read Web Storage.
 */
export function sessionHoldsFlowData(): boolean {
  return FLOW_SESSION_KEYS.some((key) => readItem('session', key) !== null)
}
