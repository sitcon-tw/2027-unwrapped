// Test-only fetch mock for the backend, config.json and GitHub. Not imported by app code.
import { vi } from 'vitest'

export interface MockCall {
  url: string
  method: string
  credentials: RequestCredentials
  mode: RequestMode
  keepalive: boolean
  /** Request content-type; JSON bodies are parsed whether it is application/json or text/plain. */
  contentType: string | null
  authorization: string | null
  body: unknown
  /** location.href at the moment the request was sent. */
  locationAtCall: string
}

export type Route = (req: Request, body: unknown) => Response | Promise<Response>

export function json(body: unknown, status = 200, type = 'application/json'): Response {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': type },
  })
}

export const META_ON = {
  version: '1.0.0',
  features: { cards: true, twins: true, groups: true, questions: true, github: true },
  github_client_id: 'Iv1.testclient',
  purge_after: '2027-03-13T23:59:59+08:00',
}

/**
 * Stub globalThis.fetch. `routes` maps "METHOD url-prefix" (or a URL suffix like
 * "config.json") to a handler. Unmatched requests reject like a network failure.
 */
export function mockFetch(routes: Record<string, Route>) {
  const calls: MockCall[] = []
  const fn = vi.fn(async (input: Request) => {
    const req = input
    const text = req.method === 'GET' ? '' : await req.clone().text()
    let body: unknown = text
    try {
      body = text ? (JSON.parse(text) as unknown) : null
    } catch {
      // keep text
    }
    calls.push({
      url: req.url,
      method: req.method,
      credentials: req.credentials,
      mode: req.mode,
      keepalive: req.keepalive,
      contentType: req.headers.get('content-type'),
      authorization: req.headers.get('authorization'),
      body,
      locationAtCall: globalThis.location.href,
    })
    for (const [key, handler] of Object.entries(routes)) {
      const [method, prefix] = key.includes(' ') ? key.split(' ', 2) : ['*', key]
      if (method !== '*' && method !== req.method) continue
      if (req.url.startsWith(prefix!) || req.url.endsWith(prefix!)) return handler(req, body)
    }
    throw new TypeError(`network error: ${req.method} ${req.url}`)
  })
  vi.stubGlobal('fetch', fn)
  return { fn, calls }
}

/** Every value in localStorage and sessionStorage, concatenated. */
export function allStorage(): string {
  const out: string[] = []
  for (const s of [localStorage, sessionStorage]) {
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i)!
      out.push(k, s.getItem(k) ?? '')
    }
  }
  return out.join('\n')
}
