import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { initBackend, resetBackendForTests } from '@/api/backend'
import { allStorage, json, META_ON, mockFetch, type Route } from '@/api/mock-backend.test-helper'
import { initialState, store } from '@/data/store'
import { parseDeleteHash, recordUpload } from '@/data/uploads'
import { fixtureViewModel } from '@/routes/cards/lab/fixtures'

import { deleteRecord, deleteUpload } from './delete'
import {
  buildCardRequest,
  readmeFields,
  readmeMarkdown,
  readmeTarget,
  uploadReadmeCard,
  utmContentFor,
} from './upload'

const API = 'https://api.unwrapped.test'
const ID = 'cardAbCdEfGh12'
// Canary: a token that must never show up in Web Storage.
const TOKEN = 'C'.repeat(38) + 'nary_'
const CREATED = {
  id: ID,
  delete_token: TOKEN,
  readme_url: `${API}/v1/cards/${ID}/readme.svg`,
  og_url: `${API}/v1/cards/${ID}/og.png`,
  share_url: `${API}/s/${ID}`,
}

function routes(over: Record<string, Route> = {}): Record<string, Route> {
  return {
    'config.json': () => json({ apiBase: API, allowedBackends: [API] }),
    [`GET ${API}/v1/meta`]: () => json(META_ON),
    [`POST ${API}/v1/cards`]: () => json(CREATED, 201),
    [`DELETE ${API}/v1/cards/${ID}`]: () => new Response(null, { status: 204 }),
    ...over,
  }
}

async function setup(over: Record<string, Route> = {}) {
  const mock = mockFetch(routes(over))
  await initBackend(false)
  return mock
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  store.setState(initialState())
  resetBackendForTests()
})
afterEach(() => vi.unstubAllGlobals())

describe('readme fields', () => {
  const vm = fixtureViewModel('full', { verdictIndex: 0 })
  const fields = readmeFields(vm)!

  it('takes the persona code, celebrity id and chosen verdict from the view model', () => {
    expect(vm.cards.B.ok && fields.persona).toBe(vm.cards.B.ok ? vm.cards.B.value.code : null)
    const celeb = vm['celebrity-match']
    expect(fields.celebrityId).toBe(celeb.ok ? celeb.value.matches[0]!.celebrityId : null)
    expect(fields.verdict).toBe(vm.cards.C.ok ? vm.cards.C.value.text : null)
  })

  it('sends the verdict only when ticked, and never the display name', () => {
    const without = buildCardRequest(fields, { withVerdict: false, card: 'C' })
    expect(without).not.toHaveProperty('verdict')
    expect(without).not.toHaveProperty('verdict_agent')
    expect(without).not.toHaveProperty('display_name')
    expect(without).toMatchObject({ card_kind: 'readme', utm_content: 'card-c' })
    const withV = buildCardRequest(fields, { withVerdict: true })
    expect(withV.verdict).toBe(fields.verdict)
    expect(withV.utm_content).toBe('card-readme')
  })

  it('has no README card without a persona', () => {
    const noPersona = {
      ...vm,
      cards: { ...vm.cards, B: { ok: false, reason: 'insufficient-data' } },
    } as unknown as typeof vm
    expect(readmeFields(noPersona)).toBeNull()
  })

  it('tags links with utm_source=unwrapped and the right medium/content', () => {
    expect(utmContentFor('A')).toBe('card-a')
    expect(utmContentFor('LEAK')).toBe('card-readme')
    const target = new URL(readmeTarget('https://sitcon.org/2027/unwrapped/'))
    expect(Object.fromEntries(target.searchParams)).toEqual({
      utm_source: 'unwrapped',
      utm_medium: 'readme',
      utm_content: 'card-readme',
    })
    expect(readmeMarkdown('https://x.test/r.svg', 'https://f.test/')).toBe(
      '[![SITCON 2027 Unwrapped](https://x.test/r.svg)](https://f.test/?utm_source=unwrapped&utm_medium=readme&utm_content=card-readme)',
    )
  })
})

describe('upload and delete', () => {
  it('uploads once, keeps the token only in memory and the delete link', async () => {
    const { calls } = await setup()
    const fields = readmeFields(fixtureViewModel('full', { verdictIndex: 0 }))!
    const result = await uploadReadmeCard(buildCardRequest(fields, { withVerdict: false }))
    expect(result.kind).toBe('done')
    if (result.kind !== 'done') return
    const post = calls.find((c) => c.method === 'POST' && c.url.endsWith('/v1/cards'))!
    expect(post.authorization).toBeNull()
    expect(post.credentials).toBe('omit')
    expect(parseDeleteHash(new URL(result.card.deleteLink).hash)).toEqual({ id: ID, token: TOKEN })
    expect(result.card.shareUrl).toBe(CREATED.share_url)
    expect(store.getState().uploads.items.map((r) => r.id)).toEqual([ID])
    expect(allStorage()).not.toContain(TOKEN)

    await expect(deleteRecord(ID)).resolves.toBe('deleted')
    const del = calls.find((c) => c.method === 'DELETE')!
    expect(del.authorization).toBe(`Bearer ${TOKEN}`)
    expect(store.getState().uploads.items).toEqual([])
    expect(allStorage()).not.toContain(TOKEN)
  })

  it('reports off without a backend that offers cards, and sends nothing', async () => {
    const { calls } = await setup({
      [`GET ${API}/v1/meta`]: () =>
        json({ ...META_ON, features: { ...META_ON.features, cards: false } }),
    })
    const fields = readmeFields(fixtureViewModel('full'))!
    await expect(
      uploadReadmeCard(buildCardRequest(fields, { withVerdict: false })),
    ).resolves.toEqual({
      kind: 'off',
    })
    expect(calls.some((c) => c.url.includes('/v1/cards'))).toBe(false)
  })

  it('returns the status of a refused upload and records nothing', async () => {
    await setup({
      [`POST ${API}/v1/cards`]: () => json({ type: 'x', title: 'x', status: 422 }, 422),
    })
    const fields = readmeFields(fixtureViewModel('full'))!
    await expect(
      uploadReadmeCard(buildCardRequest(fields, { withVerdict: false })),
    ).resolves.toEqual({
      kind: 'error',
      status: 422,
    })
    expect(store.getState().uploads.items).toEqual([])
  })

  it('deletes from a bare delete link by trying cards, then questions, then twins', async () => {
    const QID = 'questionAbCd12'
    const { calls } = await setup({
      [`DELETE ${API}/v1/cards/${QID}`]: () => json({ type: 'x', title: 'x', status: 404 }, 404),
      [`DELETE ${API}/v1/questions/${QID}`]: () => new Response(null, { status: 204 }),
    })
    await expect(deleteUpload(QID, TOKEN)).resolves.toBe('deleted')
    expect(calls.filter((c) => c.method === 'DELETE').map((c) => new URL(c.url).pathname)).toEqual([
      `/v1/cards/${QID}`,
      `/v1/questions/${QID}`,
    ])
  })

  it('fails on a wrong token without trying other kinds', async () => {
    const { calls } = await setup({
      [`DELETE ${API}/v1/cards/${ID}`]: () => json({ type: 'x', title: 'x', status: 401 }, 401),
    })
    await expect(deleteUpload(ID, TOKEN)).resolves.toBe('failed')
    expect(calls.filter((c) => c.method === 'DELETE')).toHaveLength(1)
  })

  it('forgets a twin record and resets the twin state after deleting it', async () => {
    const TID = 'twinAbCdEfGh12'
    await setup({ [`DELETE ${API}/v1/twins/${TID}`]: () => new Response(null, { status: 204 }) })
    recordUpload({ id: TID, kind: 'twin', deleteToken: TOKEN })
    store.setState({ twin: { state: { status: 'waiting', id: TID } } })
    await expect(deleteRecord(TID)).resolves.toBe('deleted')
    expect(store.getState().twin.state).toEqual({ status: 'not-joined' })
    expect(store.getState().uploads.items).toEqual([])
  })

  it('leaves a recorded group with its delete token, and routes a group link to the group', async () => {
    const CODE = 'orbit-cheese-42'
    const { calls } = await setup({
      [`DELETE ${API}/v1/groups/${CODE}/members/me`]: () => new Response(null, { status: 204 }),
    })
    recordUpload({ id: CODE, kind: 'group', deleteToken: TOKEN })
    await expect(deleteRecord(CODE)).resolves.toBe('deleted')
    expect(store.getState().uploads.items).toEqual([])
    await expect(deleteUpload(CODE, TOKEN)).resolves.toBe('deleted')
    const dels = calls.filter((c) => c.method === 'DELETE')
    expect(dels.map((c) => new URL(c.url).pathname)).toEqual([
      `/v1/groups/${CODE}/members/me`,
      `/v1/groups/${CODE}/members/me`,
    ])
    expect(dels.every((c) => c.authorization === `Bearer ${TOKEN}`)).toBe(true)
    expect(allStorage()).not.toContain(TOKEN)
  })
})
