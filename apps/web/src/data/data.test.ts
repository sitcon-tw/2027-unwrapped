import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  createStore,
  declineTwin,
  holdsPersonalData,
  initialState,
  store,
  updateSlice,
  useStore,
} from './store'
import {
  deleteTokenOf,
  forgetUpload,
  makeDeleteLink,
  parseDeleteHash,
  recordUpload,
} from './uploads'

const ID = 'AbCdEfGhIjK_-1'
const TOKEN = 'T'.repeat(40) + 'a_-'

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  store.setState(initialState())
})
afterEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

describe('store', () => {
  it('notifies subscribers and replaces slices immutably', () => {
    const s = createStore({ a: { n: 1 }, b: { m: 2 } })
    const seen: number[] = []
    const off = s.subscribe(() => seen.push(s.getState().a.n))
    const b = s.getState().b
    s.setState((st) => ({ a: { n: st.a.n + 1 } }))
    off()
    s.setState({ a: { n: 9 } })
    expect(seen).toEqual([2])
    expect(s.getState().b).toBe(b)
  })

  it('useStore re-renders on slice changes', () => {
    const { result } = renderHook(() => useStore((st) => st.github.status))
    expect(result.current).toBe('idle')
    act(() => updateSlice('github', { status: 'fetching' }))
    expect(result.current).toBe('fetching')
  })

  it('keeps the payload string in memory only', () => {
    updateSlice('payload', { raw: 'SC42:abc' })
    expect(sessionStorage.length + localStorage.length).toBe(0)
    expect(holdsPersonalData()).toBe(true)
    // a reload starts from scratch: nothing is read back
    expect(initialState().payload.raw).toBeNull()
  })

  it('remembers a declined twin for the page lifetime only', () => {
    declineTwin()
    expect(store.getState().twin.state).toEqual({ status: 'declined' })
    expect(sessionStorage.length + localStorage.length).toBe(0)
    expect(initialState().twin.state).toEqual({ status: 'not-joined' })
  })

  it('holdsPersonalData is false for a fresh page', () => {
    expect(holdsPersonalData(initialState())).toBe(false)
  })

  it('counts an identity ticket as personal data', () => {
    updateSlice('github', { identityTicket: { value: 'x.y', expiresAt: Date.now() + 60_000 } })
    expect(holdsPersonalData()).toBe(true)
  })
})

describe('uploads', () => {
  it('builds a delete link with the token in the hash', () => {
    const link = makeDeleteLink(ID, TOKEN, 'https://sitcon.org/2027/unwrapped/')
    expect(link).toBe(`https://sitcon.org/2027/unwrapped/me#del=${ID}.${TOKEN}`)
    const url = new URL(link)
    expect(url.search).toBe('')
    expect(url.pathname).not.toContain(TOKEN)
    expect(parseDeleteHash(url.hash)).toEqual({ id: ID, token: TOKEN })
    expect(() => makeDeleteLink('bad id', TOKEN)).toThrow()
    expect(() => makeDeleteLink(ID, 'short')).toThrow()
    expect(parseDeleteHash('#del=x.y')).toBeNull()
  })

  it('records uploads in memory only, and forgets them', () => {
    const rec = recordUpload(
      { id: ID, kind: 'card', deleteToken: TOKEN },
      new Date('2026-12-04T00:00:00Z'),
    )
    expect(rec.deleteLink).toBe(`${location.origin}/me#del=${ID}.${TOKEN}`)
    expect(rec.createdAt).toBe('2026-12-04T00:00:00.000Z')
    expect(deleteTokenOf(rec)).toBe(TOKEN)
    expect(store.getState().uploads.items).toEqual([rec])
    expect(localStorage.length + sessionStorage.length).toBe(0)

    forgetUpload(ID)
    expect(store.getState().uploads.items).toEqual([])
  })
})
