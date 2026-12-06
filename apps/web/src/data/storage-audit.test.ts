// T1 F-WEB-2: after every flow, Web Storage holds no token, payload or upload record. The
// only key allowed to remain is the backend choice, and only for an allowlisted base.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { resetAnalyticsForTests, track } from '../analytics'
import {
  confirmBackend,
  initBackend,
  resetBackendForTests,
  saveBackendSetting,
} from '../api/backend'
import { json, META_ON, mockFetch } from '../api/mock-backend.test-helper'
import { declineTwin, joinTwin, leaveTwin, refreshTwin } from '../api/twins'
import recorded from '../auth/fixtures/github-recorded.json'
import {
  completeGitHubLogin,
  identityAuthorization,
  reauthForIdentity,
  startGitHubLogin,
} from '../auth/github'
import { GITHUB_GRAPHQL } from '../auth/snapshot'
import { STORAGE_KEYS } from './storage'
import { initialState, store, updateSlice } from './store'
import { recordUpload } from './uploads'

const API = 'https://api.unwrapped.test'
const ALT = 'https://alt.unwrapped.test'
const EVIL = 'https://evil.example'
const SNAPSHOT_TOKEN = 'gho_SNAPSHOTcanary000000000'
const IDENTITY_TOKEN = 'gho_IDENTITYcanary000000000'
const SNAPSHOT_TICKET = `SNAPSHOTticketCanary.${'s'.repeat(43)}`
const IDENTITY_TICKET = `IDENTITYticketCanary.${'i'.repeat(43)}`
const TWIN_ID = 'twinCanary0001'
const TWIN_TOKEN = 'TwinCanaryDeleteToken'.padEnd(43, 'x')
const CARD_ID = 'cardCanary0001'
const CARD_TOKEN = 'CardCanaryDeleteToken'.padEnd(43, 'y')
const PAYLOAD = 'SC42:PAYLOADcanary-year-data'
const CANARIES = [
  SNAPSHOT_TOKEN,
  IDENTITY_TOKEN,
  SNAPSHOT_TICKET,
  IDENTITY_TICKET,
  TWIN_ID,
  TWIN_TOKEN,
  CARD_ID,
  CARD_TOKEN,
  PAYLOAD,
  'abc123', // OAuth code
  'octo-cat', // GitHub login from the snapshot
  'deleteLink',
  'confirmed',
  EVIL,
]

function dump(): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [area, s] of [
    ['local', localStorage],
    ['session', sessionStorage],
  ] as const) {
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i)!
      out[`${area}:${k}`] = s.getItem(k) ?? ''
    }
  }
  return out
}

function expectClean() {
  const d = dump()
  const text = JSON.stringify(d)
  for (const c of CANARIES) expect(text, `storage leaked ${c}`).not.toContain(c)
  for (const key of Object.keys(d)) expect(key).toBe(`local:${STORAGE_KEYS.backendSetting}`)
  const setting = d[`local:${STORAGE_KEYS.backendSetting}`]
  if (setting !== undefined) {
    expect([API, ALT]).toContain((JSON.parse(setting) as { base: string }).base)
  }
}

let tokenCount = 0
function routes() {
  return {
    'config.json': () => json({ apiBase: API, allowedBackends: [API, ALT], gtmId: 'GTM-ABC1234' }),
    [`GET ${API}/v1/meta`]: () => json(META_ON),
    [`GET ${ALT}/v1/meta`]: () => json(META_ON),
    [`GET ${EVIL}/v1/meta`]: () => json(META_ON),
    [`POST ${API}/v1/github/token`]: () => {
      const first = tokenCount++ === 0
      return json({
        access_token: first ? SNAPSHOT_TOKEN : IDENTITY_TOKEN,
        identity_ticket: first ? SNAPSHOT_TICKET : IDENTITY_TICKET,
        identity_ticket_expires_at: new Date(Date.now() + 7_200_000).toISOString(),
      })
    },
    [`POST ${API}/v1/github/revoke`]: () => new Response(null, { status: 204 }),
    [`POST ${API}/v1/twins`]: () =>
      json({ id: TWIN_ID, delete_token: TWIN_TOKEN, status: 'waiting', match: null }, 201),
    [`GET ${API}/v1/twins/${TWIN_ID}`]: () =>
      json({ status: 'matched', match: { city: 'KHH', gift_command: 1, similarity: 900 } }),
    [`DELETE ${API}/v1/twins/${TWIN_ID}`]: () => new Response(null, { status: 204 }),
    [`POST ${API}/v1/events`]: () => new Response(null, { status: 204 }),
    [`POST ${GITHUB_GRAPHQL}`]: (_req: Request, body: unknown) =>
      json(
        (body as { query: string }).query.includes('UnwrappedSnapshot')
          ? recorded.graphqlSnapshot
          : recorded.graphqlFollowUp,
      ),
  }
}

async function oauth(kind: 'snapshot' | 'identity') {
  let url = ''
  const navigate = (u: string) => (url = u)
  if (kind === 'identity') await reauthForIdentity('/groups', navigate)
  else await startGitHubLogin({ navigate })
  const state = new URL(url).searchParams.get('state')!
  history.replaceState(null, '', `/auth/github?code=abc123&state=${state}`)
  await completeGitHubLogin()
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  store.setState(initialState())
  resetBackendForTests()
  resetAnalyticsForTests()
  history.replaceState(null, '', '/')
  tokenCount = 0
})
afterEach(() => {
  vi.unstubAllGlobals()
  resetAnalyticsForTests()
})

it('no flow leaves a token, payload or upload record in Web Storage', async () => {
  mockFetch(routes())

  // Startup and backend selection, including a non-allowlisted host confirmed for this page.
  await initBackend(false)
  await saveBackendSetting(EVIL, false)
  await confirmBackend(false)
  expect(store.getState().backend).toMatchObject({ base: EVIL, confirmed: true })
  expectClean()
  await saveBackendSetting(ALT, false)
  expectClean()
  await saveBackendSetting(API, false)
  expectClean()

  // Paste the year data.
  updateSlice('payload', { raw: PAYLOAD })
  expectClean()

  // GitHub login for the snapshot.
  await oauth('snapshot')
  expect(store.getState().github.snapshot?.login).toBe('octo-cat')
  expectClean()

  // Identity re-login and the ticket it leaves in memory.
  await oauth('identity')
  history.replaceState(null, '', '/groups')
  expect(identityAuthorization()).toBe(`Ticket ${IDENTITY_TICKET}`)
  expectClean()

  // Twin: join, refresh, leave, decline.
  history.replaceState(null, '', '/story')
  const req = {
    vector: Array<number>(32).fill(1),
    ageConfirmed: true as const,
    city: 'TPE',
    giftCommand: 3,
  }
  await joinTwin(req)
  await refreshTwin()
  expectClean()
  await leaveTwin()
  declineTwin()
  expectClean()

  // A card upload and its delete link.
  recordUpload({ id: CARD_ID, kind: 'card', deleteToken: CARD_TOKEN })
  expect(store.getState().uploads.items).toHaveLength(1)
  expectClean()

  // Analytics.
  history.replaceState(null, '', '/cards')
  track({ name: 'share_click', card: 'A' })
  track({ name: 'card_download', card: 'README' })
  expectClean()

  // The allowlisted choice is the only thing that stays.
  expect(Object.keys(dump())).toEqual([`local:${STORAGE_KEYS.backendSetting}`])
})

it('a GitHub login that is abandoned midway leaves nothing once the callback is handled', async () => {
  mockFetch(routes())
  await initBackend(false)
  let url = ''
  await startGitHubLogin({ navigate: (u) => (url = u) })
  expect(url).not.toBe('')
  history.replaceState(null, '', '/auth/github?error=access_denied&state=x')
  await expect(completeGitHubLogin()).rejects.toThrow()
  expectClean()
})
