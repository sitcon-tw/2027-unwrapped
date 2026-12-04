// Reliable revoke of GitHub tokens (T1 F-WEB-4).
//
// - Every live token is held here, in module memory, with the backend it came through, so a
//   revoke can be retried after the store forgot it and after the backend selection changed.
// - Each revoke is a keepalive fetch with a text/plain JSON body (CORS simple request), retried up to 3 times with backoff on network errors,
//   429 (honouring Retry-After) and 5xx.
// - On pagehide, every token still live gets one more keepalive attempt.

import { createApiClient, TEXT_JSON_HEADERS } from '../api/client'

export const REVOKE_RETRIES = 3
/** Delay before retry n (0-based). */
export const REVOKE_BACKOFF_MS = [500, 2_000, 5_000] as const
const MAX_RETRY_AFTER_MS = 10_000

/** token -> backend base. */
const live = new Map<string, string>()
const pagehideSent = new Set<string>()
let listening = false

function sync(): void {
  const want = live.size > 0
  if (want === listening) return
  if (want) globalThis.addEventListener('pagehide', onPagehide)
  else globalThis.removeEventListener('pagehide', onPagehide)
  listening = want
}

function send(token: string, base: string): Promise<Response> {
  return createApiClient(base)
    .POST('/v1/github/revoke', { body: { token }, keepalive: true, headers: TEXT_JSON_HEADERS })
    .then((r) => r.response)
}

function onPagehide(): void {
  for (const [token, base] of live) {
    if (pagehideSent.has(token)) continue
    pagehideSent.add(token)
    send(token, base).catch(() => undefined)
  }
}

/** Register a token as live so pagehide revokes it if nothing else does first. */
export function holdToken(token: string, base: string): void {
  live.set(token, base)
  sync()
}

function retryDelay(attempt: number, response: Response | null): number {
  const backoff = REVOKE_BACKOFF_MS[Math.min(attempt, REVOKE_BACKOFF_MS.length - 1)]!
  const header = response?.headers.get('retry-after')
  const seconds = header ? Number(header) : NaN
  if (!Number.isFinite(seconds) || seconds < 0) return backoff
  return Math.max(backoff, Math.min(seconds * 1000, MAX_RETRY_AFTER_MS))
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * Revoke `token` through `base`. Resolves true once the backend confirmed it, false when it
 * gave up (non-retryable answer, or retries exhausted). Never throws.
 */
export async function revokeToken(token: string, base: string): Promise<boolean> {
  holdToken(token, base)
  try {
    for (let attempt = 0; ; attempt++) {
      let response: Response | null = null
      try {
        response = await send(token, base)
        if (response.ok) return true
        if (response.status !== 429 && response.status < 500) return false
      } catch {
        // Network error or timeout: retry.
      }
      if (attempt >= REVOKE_RETRIES) return false
      await sleep(retryDelay(attempt, response))
    }
  } finally {
    live.delete(token)
    pagehideSent.delete(token)
    sync()
  }
}

/** Tokens not yet revoked (count only; for tests and diagnostics). */
export function liveTokenCount(): number {
  return live.size
}
