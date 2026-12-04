import { describe, expect, it, vi } from 'vitest'

import { call, createApiClient } from './client'
import { ApiError, CLIENT_PROBLEM } from './problem'

const BASE = 'https://api.example.test'

function jsonResponse(body: unknown, status = 200, type = 'application/json') {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': type } })
}

describe('api client', () => {
  it('sends every request with credentials omit, cors mode and a timeout signal', async () => {
    const seen: Request[] = []
    const api = createApiClient(BASE, {
      fetch: (req) => {
        seen.push(req)
        return Promise.resolve(jsonResponse({ status: 'ok' }))
      },
    })
    await expect(call(api.GET('/v1/health'))).resolves.toEqual({ status: 'ok' })
    expect(seen).toHaveLength(1)
    const req = seen[0]!
    expect(req.url).toBe(`${BASE}/v1/health`)
    expect(req.credentials).toBe('omit')
    expect(req.mode).toBe('cors')
    expect(req.signal).toBeDefined()
  })

  it('parses problem+json errors', async () => {
    const api = createApiClient(BASE, {
      fetch: () =>
        Promise.resolve(
          jsonResponse(
            {
              type: 'https://unwrapped.sitcon.org/problems/feature-off',
              title: 'Feature off',
              status: 404,
              detail: 'github is disabled',
              extra: 'dropped',
            },
            404,
            'application/problem+json',
          ),
        ),
    })
    const err = await call(api.GET('/v1/meta')).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect((err as ApiError).problem).toEqual({
      type: 'https://unwrapped.sitcon.org/problems/feature-off',
      title: 'Feature off',
      status: 404,
      detail: 'github is disabled',
    })
  })

  it('turns a non-problem error body into a Problem with the status', async () => {
    const api = createApiClient(BASE, {
      fetch: () =>
        Promise.resolve(
          new Response('bad gateway', {
            status: 502,
            statusText: 'Bad Gateway',
            headers: { 'x-request-id': 'r1' },
          }),
        ),
    })
    const err = (await call(api.GET('/v1/meta')).catch((e: unknown) => e)) as ApiError
    expect(err.problem).toEqual({
      type: CLIENT_PROBLEM.unknown,
      title: 'Bad Gateway',
      status: 502,
      request_id: 'r1',
    })
  })

  it('maps network failures and timeouts to client problems', async () => {
    const offline = createApiClient(BASE, { fetch: () => Promise.reject(new TypeError('failed')) })
    const err = (await call(offline.GET('/v1/meta')).catch((e: unknown) => e)) as ApiError
    expect(err.problem.type).toBe(CLIENT_PROBLEM.network)

    vi.useFakeTimers()
    try {
      const slow = createApiClient(BASE, {
        timeoutMs: 50,
        fetch: (req) =>
          new Promise((_, reject) => {
            req.signal.addEventListener('abort', () => reject(req.signal.reason as Error))
          }),
      })
      const pending = call(slow.GET('/v1/meta')).catch((e: unknown) => e)
      await vi.advanceTimersByTimeAsync(60)
      expect(((await pending) as ApiError).problem.type).toBe(CLIENT_PROBLEM.timeout)
    } finally {
      vi.useRealTimers()
    }
  })
})
