import createClient, { type Client } from 'openapi-fetch'

import { ApiError, toProblem, transportProblem } from './problem'
import type { paths } from './schema.gen'

export type ApiClient = Client<paths>
export type FetchLike = (input: Request) => Promise<Response>

/** Default per-request timeout. The backend is optional, so a slow one must not hang the UI. */
export const DEFAULT_TIMEOUT_MS = 10_000

export interface ApiClientOptions {
  timeoutMs?: number
  /** Injected in tests; defaults to globalThis.fetch at call time. */
  fetch?: FetchLike
}

/** Every request to any backend: no cookies, CORS mode, bounded time. */
export const REQUEST_DEFAULTS = { credentials: 'omit', mode: 'cors' } as const satisfies RequestInit

/**
 * Headers for keepalive calls (revoke, events): a JSON body labelled text/plain makes the
 * request a CORS simple request, with no preflight that could be cut off on pagehide. The
 * server accepts JSON under either content type.
 */
export const TEXT_JSON_HEADERS = { 'content-type': 'text/plain;charset=UTF-8' } as const

/** Wrap fetch so each request gets the defaults and aborts after `timeoutMs`. */
export function guardedFetch(timeoutMs = DEFAULT_TIMEOUT_MS, fetchImpl?: FetchLike): FetchLike {
  return (input) => {
    const signal = AbortSignal.any([input.signal, AbortSignal.timeout(timeoutMs)])
    const request = new Request(input, { ...REQUEST_DEFAULTS, signal })
    return (fetchImpl ?? globalThis.fetch)(request)
  }
}

/** Typed client for one backend base URL (origin + path, no trailing slash). */
export function createApiClient(baseUrl: string, options: ApiClientOptions = {}): ApiClient {
  return createClient<paths>({
    baseUrl,
    ...REQUEST_DEFAULTS,
    fetch: guardedFetch(options.timeoutMs, options.fetch),
  })
}

interface Result<D> {
  data?: D
  error?: unknown
  response: Response
}

/**
 * Await an openapi-fetch call and return its data, or reject with ApiError carrying a
 * problem+json Problem (synthesized for transport failures and non-problem bodies).
 */
export async function call<D>(pending: Promise<Result<D>>): Promise<D> {
  let result: Result<D>
  try {
    result = await pending
  } catch (cause) {
    throw new ApiError(transportProblem(cause))
  }
  if (!result.response.ok || result.error !== undefined) {
    throw new ApiError(toProblem(result.response, result.error))
  }
  return result.data as D
}
