import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { resetAnalyticsForTests } from '@/analytics'
import { initBackend, resetBackendForTests } from '@/api/backend'
import { json, META_ON, mockFetch, type Route } from '@/api/mock-backend.test-helper'
import { completeGitHubLogin, startGitHubLogin } from '@/auth/github'
import recorded from '@/auth/fixtures/github-recorded.json'
import { GITHUB_GRAPHQL } from '@/auth/snapshot'
import { STORAGE_KEYS } from '@/data/storage'
import { initialState, store } from '@/data/store'

import { runIntent, startGroupAction } from './actions'
import type { GroupIntent } from './intent'

const API = 'https://api.unwrapped.test'
const TOKEN = 'gho_groupsflow0000000000'
const TICKET = `${'T'.repeat(55)}.${'k'.repeat(43)}`
const CODE = 'orbit-lavender-42'
const FIELDS = { persona: 'HDMI', commits: 812, question: 1 }
const JOIN: GroupIntent = { action: 'join', code: CODE, fields: FIELDS }

function problem(status: number): Response {
  return json({ type: 'about:blank', title: 'x', status }, status, 'application/problem+json')
}

function routes(over: Record<string, Route> = {}): Record<string, Route> {
  return {
    'config.json': () => json({ apiBase: API, allowedBackends: [API] }),
    [`GET ${API}/v1/meta`]: () => json(META_ON),
    [`POST ${API}/v1/github/token`]: () =>
      json({
        access_token: TOKEN,
        token_type: 'bearer',
        scope: 'read:user,repo',
        identity_ticket: TICKET,
        identity_ticket_expires_at: new Date(Date.now() + 2 * 3600_000).toISOString(),
      }),
    [`POST ${API}/v1/github/revoke`]: () => new Response(null, { status: 204 }),
    [`POST ${GITHUB_GRAPHQL}`]: (_req, body) =>
      json(
        (body as { query: string }).query.includes('UnwrappedSnapshot')
          ? recorded.graphqlSnapshot
          : recorded.graphqlFollowUp,
      ),
    [`POST ${API}/v1/groups/${CODE}/members`]: () =>
      json({ code: CODE, members: 3, delete_token: 'd'.repeat(43) }, 201),
    [`POST ${API}/v1/groups`]: () => json({ code: CODE, name: 'SITCON' }, 201),
    ...over,
  }
}

/** The year-data login (scope `read:user repo`), back on /groups afterwards. */
async function snapshotLogin(purpose: 'snapshot' | 'identity' = 'snapshot') {
  let url = ''
  await startGitHubLogin({ purpose, navigate: (u) => (url = u) })
  const state = new URL(url).searchParams.get('state')!
  history.replaceState(null, '', `/auth/github?code=abc&state=${state}`)
  await completeGitHubLogin()
  history.replaceState(null, '', '/groups')
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  store.setState(initialState())
  resetBackendForTests()
  resetAnalyticsForTests()
  history.replaceState(null, '', '/groups')
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('joining or creating with the ticket from the first login', () => {
  it('joins in place with `Ticket`, without a second GitHub login', async () => {
    const { calls } = mockFetch(routes())
    await initBackend(false)
    await snapshotLogin()
    const navigate = vi.fn()

    const outcome = await startGroupAction(JOIN, navigate)

    expect(outcome).toEqual({ view: { kind: 'waiting', code: CODE, members: 3 }, problem: null })
    expect(navigate).not.toHaveBeenCalled()
    expect(sessionStorage.getItem(STORAGE_KEYS.oauthPending)).toBeNull()
    const joins = calls.filter((c) => c.url === `${API}/v1/groups/${CODE}/members`)
    expect(joins).toHaveLength(1)
    expect(joins[0]!.authorization).toBe(`Ticket ${TICKET}`)
    expect(joins[0]!.body).toEqual({ persona: 'HDMI', commits: 812, top_question_type: 1 })
    // One exchange in all (the first login), and no GitHub token ever reaches the groups API.
    expect(calls.filter((c) => c.url.endsWith('/v1/github/token'))).toHaveLength(1)
    for (const c of calls.filter((c) => c.url.includes('/v1/groups'))) {
      expect(c.authorization).not.toContain(TOKEN)
    }
  })

  it('creates and joins the creator with the same ticket', async () => {
    const { calls } = mockFetch(routes())
    await initBackend(false)
    await snapshotLogin()
    const navigate = vi.fn()

    const outcome = await startGroupAction(
      { action: 'create', name: 'SITCON', fields: FIELDS },
      navigate,
    )

    expect(outcome?.view).toEqual({ kind: 'waiting', code: CODE, members: 3 })
    expect(navigate).not.toHaveBeenCalled()
    const groupCalls = calls.filter((c) => c.url.startsWith(`${API}/v1/groups`))
    expect(groupCalls.map((c) => [c.url, c.authorization])).toEqual([
      [`${API}/v1/groups`, `Ticket ${TICKET}`],
      [`${API}/v1/groups/${CODE}/members`, `Ticket ${TICKET}`],
    ])
  })

  it('reports a missing group in place', async () => {
    mockFetch(routes({ [`POST ${API}/v1/groups/${CODE}/members`]: () => problem(404) }))
    await initBackend(false)
    await snapshotLogin()
    const navigate = vi.fn()
    const outcome = await startGroupAction(JOIN, navigate)
    expect(outcome).toMatchObject({ view: { kind: 'form' }, problem: 'not-found', code: CODE })
    expect(navigate).not.toHaveBeenCalled()
  })
})

describe('falling back to the identity login', () => {
  function expectIdentityLogin(navigate: ReturnType<typeof vi.fn>) {
    expect(navigate).toHaveBeenCalledTimes(1)
    const url = new URL(navigate.mock.calls[0]![0] as string)
    expect(url.origin + url.pathname).toBe('https://github.com/login/oauth/authorize')
    expect(url.searchParams.has('scope')).toBe(false)
    const pending = JSON.parse(sessionStorage.getItem(STORAGE_KEYS.oauthPending)!) as {
      purpose: string
      returnTo: string
    }
    expect(pending.purpose).toBe('identity')
    expect(pending.returnTo).toBe(`/groups#join=${CODE}&p=HDMI&c=812&q=1`)
  }

  it('without a ticket (a username was typed, or a reload)', async () => {
    const { calls } = mockFetch(routes())
    await initBackend(false)
    const navigate = vi.fn()
    await expect(startGroupAction(JOIN, navigate)).resolves.toBeNull()
    expectIdentityLogin(navigate)
    expect(calls.some((c) => c.url.includes('/v1/groups'))).toBe(false)
  })

  it('when the ticket has expired', async () => {
    const { calls } = mockFetch(routes())
    await initBackend(false)
    await snapshotLogin()
    const ticket = store.getState().github.identityTicket!
    store.setState({
      github: { ...store.getState().github, identityTicket: { ...ticket, expiresAt: Date.now() } },
    })
    const navigate = vi.fn()
    await expect(startGroupAction(JOIN, navigate)).resolves.toBeNull()
    expectIdentityLogin(navigate)
    expect(calls.some((c) => c.url.includes('/v1/groups'))).toBe(false)
    expect(store.getState().github.identityTicket).toBeNull()
  })

  it('when the backend refuses the ticket, which is then dropped', async () => {
    mockFetch(routes({ [`POST ${API}/v1/groups/${CODE}/members`]: () => problem(401) }))
    await initBackend(false)
    await snapshotLogin()
    const navigate = vi.fn()
    await expect(startGroupAction(JOIN, navigate)).resolves.toBeNull()
    expectIdentityLogin(navigate)
    expect(store.getState().github.identityTicket).toBeNull()
  })

  it('then runs the action with the ticket from the identity login', async () => {
    const { calls } = mockFetch(routes())
    await initBackend(false)
    await snapshotLogin('identity')
    // The identity login's token was revoked; only the ticket is left.
    expect(store.getState().github.token).toBeNull()
    const outcome = await runIntent(JOIN)
    expect(outcome.view).toEqual({ kind: 'waiting', code: CODE, members: 3 })
    const join = calls.find((c) => c.url === `${API}/v1/groups/${CODE}/members`)!
    expect(join.authorization).toBe(`Ticket ${TICKET}`)
  })

  it('a returning intent without a ticket is just the form, filled in', async () => {
    const { calls } = mockFetch(routes())
    await initBackend(false)
    await expect(runIntent(JOIN)).resolves.toEqual({
      view: { kind: 'form' },
      problem: null,
      code: CODE,
    })
    expect(calls.some((c) => c.url.includes('/v1/groups'))).toBe(false)
  })
})
