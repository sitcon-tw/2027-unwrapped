import type { TwinJoinRequest } from '@unwrapped/model'
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useStoryServices } from '../data/services'
import { STORAGE_KEYS } from '../data/storage'
import { initialState, store } from '../data/store'
import { hydrateUploads } from '../data/uploads'
import { initBackend } from './backend'
import { allStorage, json, META_ON, mockFetch, type Route } from './mock-backend.test-helper'
import { declineTwin, hydrateTwin, joinTwin, leaveTwin, refreshTwin, TWIN_PROBLEM } from './twins'

const API = 'https://api.unwrapped.test'
const ID = 'twinAbCdEfGh12'
const TOKEN = 'D'.repeat(40) + 'x_-'
const REQ: TwinJoinRequest = {
  vector: Array.from({ length: 32 }, (_, i) => i * 100 - 1600),
  ageConfirmed: true,
  city: 'TPE',
  giftCommand: 42,
}
const MATCH = { city: 'KHH', gift_command: 7, similarity: 912 }

function routes(over: Record<string, Route> = {}): Record<string, Route> {
  return {
    'config.json': () => json({ apiBase: API, allowedBackends: [API] }),
    [`GET ${API}/v1/meta`]: () => json(META_ON),
    [`POST ${API}/v1/twins`]: () =>
      json({ id: ID, delete_token: TOKEN, status: 'waiting', match: null }, 201),
    [`GET ${API}/v1/twins/${ID}`]: () => json({ status: 'matched', match: MATCH }),
    [`DELETE ${API}/v1/twins/${ID}`]: () => new Response(null, { status: 204 }),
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
})
afterEach(() => vi.unstubAllGlobals())

describe('joinTwin', () => {
  it('refuses without 18+ confirmation and never calls the API', async () => {
    const { calls } = await setup()
    const noAge = { ...REQ, ageConfirmed: false } as unknown as TwinJoinRequest
    await expect(joinTwin(noAge)).resolves.toEqual({
      status: 'error',
      problem: TWIN_PROBLEM.ageNotConfirmed,
    })
    const missing: Partial<TwinJoinRequest> = { ...REQ }
    delete missing.ageConfirmed
    await joinTwin(missing as TwinJoinRequest)
    expect(calls.some((c) => c.url.includes('/v1/twins'))).toBe(false)
  })

  it('refuses a malformed request locally', async () => {
    const { calls } = await setup()
    for (const bad of [{ vector: [1, 2] }, { city: 'tpe' }, { giftCommand: 70000 }]) {
      const s = await joinTwin({ ...REQ, ...bad })
      expect(s).toEqual({ status: 'error', problem: TWIN_PROBLEM.invalid })
    }
    expect(calls.some((c) => c.url.includes('/v1/twins'))).toBe(false)
  })

  it('not-joined -> joining -> waiting, recording id and token in sessionStorage only', async () => {
    const { calls } = await setup()
    expect(store.getState().twin.state).toEqual({ status: 'not-joined' })
    const seen: string[] = []
    const off = store.subscribe(() => seen.push(store.getState().twin.state.status))
    const state = await joinTwin(REQ)
    off()
    expect(seen).toContain('joining')
    expect(state).toEqual({ status: 'waiting', id: ID })
    const post = calls.find((c) => c.method === 'POST' && c.url === `${API}/v1/twins`)!
    expect(post.body).toEqual({
      vector: REQ.vector,
      age_confirmed: true,
      city: 'TPE',
      gift_command: 42,
    })
    expect(post.credentials).toBe('omit')
    expect(store.getState().uploads.items).toMatchObject([{ id: ID, kind: 'twin' }])
    expect(sessionStorage.getItem(STORAGE_KEYS.uploads)).toContain(TOKEN)
    expect(localStorage.length).toBe(0)
  })

  it('goes straight to matched when the server already has a match', async () => {
    await setup({
      [`POST ${API}/v1/twins`]: () =>
        json({ id: ID, delete_token: TOKEN, status: 'matched', match: MATCH }, 201),
    })
    await expect(joinTwin(REQ)).resolves.toEqual({
      status: 'matched',
      id: ID,
      match: { city: 'KHH', giftCommand: 7, similarity: 912 },
    })
  })

  it('maps a server problem into the error state', async () => {
    await setup({
      [`POST ${API}/v1/twins`]: () =>
        json(
          {
            type: 'https://unwrapped.sitcon.org/problems/rate-limited',
            title: 'Slow down',
            status: 429,
          },
          429,
          'application/problem+json',
        ),
    })
    await expect(joinTwin(REQ)).resolves.toEqual({
      status: 'error',
      problem: 'https://unwrapped.sitcon.org/problems/rate-limited',
    })
    expect(store.getState().uploads.items).toEqual([])
  })

  it('reports feature off when /v1/meta says twins are disabled', async () => {
    const { calls } = await setup({
      [`GET ${API}/v1/meta`]: () =>
        json({ ...META_ON, features: { ...META_ON.features, twins: false } }),
    })
    await expect(joinTwin(REQ)).resolves.toEqual({
      status: 'error',
      problem: TWIN_PROBLEM.featureOff,
    })
    expect(calls.some((c) => c.url.includes('/v1/twins'))).toBe(false)
  })

  it('reports feature off when the backend is offline', async () => {
    const { calls } = await setup({
      [`GET ${API}/v1/meta`]: () => Promise.reject(new TypeError('down')),
    })
    expect(store.getState().backend.status).toBe('offline')
    await expect(joinTwin(REQ)).resolves.toEqual({
      status: 'error',
      problem: TWIN_PROBLEM.featureOff,
    })
    expect(calls.some((c) => c.url.includes('/v1/twins'))).toBe(false)
  })
})

describe('refreshTwin and leaveTwin', () => {
  it('waiting -> matched, sending the delete token as bearer', async () => {
    const { calls } = await setup()
    await joinTwin(REQ)
    await expect(refreshTwin()).resolves.toMatchObject({ status: 'matched', id: ID })
    const get = calls.find((c) => c.method === 'GET' && c.url === `${API}/v1/twins/${ID}`)!
    expect(get.authorization).toBe(`Bearer ${TOKEN}`)
  })

  it('stays waiting while the server is still waiting', async () => {
    await setup({ [`GET ${API}/v1/twins/${ID}`]: () => json({ status: 'waiting', match: null }) })
    await joinTwin(REQ)
    await expect(refreshTwin()).resolves.toEqual({ status: 'waiting', id: ID })
  })

  it('goes back to not-joined when the twin was purged (404)', async () => {
    await setup({
      [`GET ${API}/v1/twins/${ID}`]: () =>
        json(
          {
            type: 'https://unwrapped.sitcon.org/problems/not-found',
            title: 'Not found',
            status: 404,
          },
          404,
        ),
    })
    await joinTwin(REQ)
    await expect(refreshTwin()).resolves.toEqual({ status: 'not-joined' })
    expect(store.getState().uploads.items).toEqual([])
  })

  it('without a joined twin, refresh is a no-op not-joined and makes no request', async () => {
    const { calls } = await setup()
    await expect(refreshTwin()).resolves.toEqual({ status: 'not-joined' })
    expect(calls.some((c) => c.url.includes('/v1/twins'))).toBe(false)
  })

  it('refresh reports feature off when the backend went offline', async () => {
    await setup()
    await joinTwin(REQ)
    store.setState({ backend: { ...store.getState().backend, status: 'offline' } })
    await expect(refreshTwin()).resolves.toEqual({
      status: 'error',
      problem: TWIN_PROBLEM.featureOff,
    })
  })

  it('leaveTwin deletes on the server and forgets id and token', async () => {
    const { calls } = await setup()
    await joinTwin(REQ)
    await expect(leaveTwin()).resolves.toEqual({ status: 'not-joined' })
    const del = calls.find((c) => c.method === 'DELETE')!
    expect(del.url).toBe(`${API}/v1/twins/${ID}`)
    expect(del.authorization).toBe(`Bearer ${TOKEN}`)
    expect(allStorage()).not.toContain(TOKEN)
  })
})

describe('session persistence', () => {
  it('a reload resumes a joined twin as waiting from sessionStorage', async () => {
    await setup()
    await joinTwin(REQ)
    store.setState(initialState())
    await initBackend(false)
    hydrateUploads()
    hydrateTwin()
    expect(store.getState().twin.state).toEqual({ status: 'waiting', id: ID })
    await expect(refreshTwin()).resolves.toMatchObject({ status: 'matched' })
  })

  it('declined survives a reload and wins over hydration', async () => {
    await setup()
    declineTwin()
    expect(store.getState().twin.state).toEqual({ status: 'declined' })
    store.setState(initialState())
    hydrateUploads()
    hydrateTwin()
    expect(store.getState().twin.state).toEqual({ status: 'declined' })
    expect(localStorage.length).toBe(0)
  })
})

describe('useStoryServices', () => {
  it('exposes features, status and twin state, and re-renders on changes', async () => {
    mockFetch(routes())
    const { result } = renderHook(() => useStoryServices())
    expect(result.current.features.twins).toBe(false)
    expect(result.current.backendStatus).toBe('unknown')
    await act(() => initBackend(false))
    expect(result.current.backendStatus).toBe('online')
    expect(result.current.features.twins).toBe(true)
    await act(async () => {
      await result.current.joinTwin(REQ)
    })
    expect(result.current.twin).toEqual({ status: 'waiting', id: ID })
    act(() => result.current.declineTwin())
    expect(result.current.twin).toEqual({ status: 'declined' })
  })

  it('reports all features false while offline', async () => {
    mockFetch(routes({ [`GET ${API}/v1/meta`]: () => Promise.reject(new TypeError('down')) }))
    const { result } = renderHook(() => useStoryServices())
    await act(() => initBackend(false))
    expect(result.current.backendStatus).toBe('offline')
    expect(Object.values(result.current.features).every((v) => v === false)).toBe(true)
  })
})
