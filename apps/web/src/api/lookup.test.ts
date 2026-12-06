import { afterEach, describe, expect, it, vi } from 'vitest'

import full from '../../../../packages/model/fixtures/full/github.json'
import { isGithubLogin, lookupGithubUser, parseSnapshot, safeAvatarUrl } from './lookup'
import { json, mockFetch } from './mock-backend.test-helper'

const API = 'https://api.unwrapped.test'
const LOOKUP = `GET ${API}/v1/github/users/`
const BODY = { ...full, login: 'octo-cat', name: 'Octo Cat', emails: ['leak@example.com'] }

function problem(status: number, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify({ type: 'about:blank', title: 'x', status }), {
    status,
    headers: { 'content-type': 'application/problem+json', ...headers },
  })
}

afterEach(() => vi.unstubAllGlobals())

describe('GitHub login rule', () => {
  it('accepts what GitHub accepts', () => {
    for (const ok of ['a', 'A1', 'octo-cat', 'a-b-c', 'x'.repeat(39), '0day']) {
      expect(isGithubLogin(ok), ok).toBe(true)
    }
  })

  it('rejects everything else', () => {
    for (const bad of [
      '',
      '-a',
      'a-',
      'a--b',
      'x'.repeat(40),
      'a b',
      'a_b',
      'a.b',
      '@octo',
      'octo/cat',
      '貓',
      'a;b',
      '$(id)',
    ]) {
      expect(isGithubLogin(bad), bad).toBe(false)
    }
  })
})

describe('lookupGithubUser', () => {
  it('asks the documented endpoint once, without credentials, and returns the snapshot', async () => {
    const { calls } = mockFetch({ [LOOKUP]: () => json(BODY) })
    const result = await lookupGithubUser(API, 'Octo-Cat')
    expect(calls).toHaveLength(1)
    expect(calls[0]!.url).toBe(`${API}/v1/github/users/Octo-Cat/snapshot?year=2026`)
    expect(calls[0]!.credentials).toBe('omit')
    expect(result.kind).toBe('ok')
    if (result.kind !== 'ok') return
    expect(result.snapshot.login).toBe('octo-cat')
    expect(result.snapshot.totalContributions).toBe(full.totalContributions)
    // Never carries addresses, whatever the server sends.
    expect(result.snapshot).not.toHaveProperty('emails')
  })

  it('maps 404 (and 400) to not-found', async () => {
    mockFetch({ [LOOKUP]: () => problem(404) })
    expect(await lookupGithubUser(API, 'nobody')).toEqual({ kind: 'not-found' })
    mockFetch({ [LOOKUP]: () => problem(400) })
    expect(await lookupGithubUser(API, 'nobody')).toEqual({ kind: 'not-found' })
  })

  it('maps 429 and 503 to unavailable, with Retry-After', async () => {
    mockFetch({ [LOOKUP]: () => problem(429, { 'retry-after': '30' }) })
    expect(await lookupGithubUser(API, 'octo-cat')).toEqual({ kind: 'unavailable', retryAfter: 30 })
    mockFetch({ [LOOKUP]: () => problem(503, { 'retry-after': '3600' }) })
    expect(await lookupGithubUser(API, 'octo-cat')).toEqual({
      kind: 'unavailable',
      retryAfter: 3600,
    })
    mockFetch({ [LOOKUP]: () => problem(502) })
    expect((await lookupGithubUser(API, 'octo-cat')).kind).toBe('unavailable')
  })

  it('treats a network failure and a malformed answer as unavailable', async () => {
    mockFetch({})
    expect((await lookupGithubUser(API, 'octo-cat')).kind).toBe('unavailable')
    mockFetch({ [LOOKUP]: () => json({ login: 'octo-cat' }) })
    expect((await lookupGithubUser(API, 'octo-cat')).kind).toBe('unavailable')
    mockFetch({ [LOOKUP]: () => new Response('<html>', { status: 200 }) })
    expect((await lookupGithubUser(API, 'octo-cat')).kind).toBe('unavailable')
  })

  it('refuses an answer about someone else', async () => {
    mockFetch({ [LOOKUP]: () => json({ ...BODY, login: 'someone-else' }) })
    expect((await lookupGithubUser(API, 'octo-cat')).kind).toBe('unavailable')
  })

  it('never sends an invalid login', async () => {
    const { calls } = mockFetch({ [LOOKUP]: () => json(BODY) })
    expect(await lookupGithubUser(API, '../meta')).toEqual({ kind: 'not-found' })
    expect(calls).toHaveLength(0)
  })

  it('rejects when aborted, so a newer lookup owns the state', async () => {
    mockFetch({
      [LOOKUP]: (req) =>
        new Promise<Response>((_, reject) =>
          req.signal.addEventListener('abort', () => reject(req.signal.reason as Error)),
        ),
    })
    const abort = new AbortController()
    const pending = lookupGithubUser(API, 'octo-cat', { signal: abort.signal })
    abort.abort()
    await expect(pending).rejects.toBeDefined()
  })
})

describe('parseSnapshot', () => {
  it('keeps only known fields and caps display text', () => {
    const s = parseSnapshot({ ...BODY, name: 'n'.repeat(500), extra: 'x' }, 'octo-cat', 2026)
    expect(s?.name).toHaveLength(64)
    expect(s && 'extra' in s).toBe(false)
  })

  it('needs the year asked for', () => {
    expect(parseSnapshot({ ...BODY, year: 2025 }, 'octo-cat', 2026)).toBeNull()
  })

  it('loads avatars from GitHub only', () => {
    expect(safeAvatarUrl('https://avatars.githubusercontent.com/u/1?v=4')).toContain('avatars.')
    expect(safeAvatarUrl('http://avatars.githubusercontent.com/u/1')).toBe('')
    expect(safeAvatarUrl('https://evil.example/u/1')).toBe('')
    expect(safeAvatarUrl('javascript:alert(1)')).toBe('')
    const s = parseSnapshot({ ...BODY, avatarUrl: 'https://evil.example/a.png' }, 'octo-cat', 2026)
    expect(s?.avatarUrl).toBe('')
  })
})
