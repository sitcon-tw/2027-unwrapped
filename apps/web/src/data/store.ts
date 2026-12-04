import type { BackendFeatures, StoreState } from '@unwrapped/model'
import { useSyncExternalStore } from 'react'

import { readItem, STORAGE_KEYS, writeItem } from './storage'

type Listener = () => void
type Update<S> = Partial<S> | ((state: S) => Partial<S>)

export interface Store<S> {
  getState: () => S
  /** Shallow-merge top-level keys. Slices are replaced, never mutated in place. */
  setState: (update: Update<S>) => void
  subscribe: (listener: Listener) => () => void
}

export function createStore<S extends object>(initial: S): Store<S> {
  let state = initial
  const listeners = new Set<Listener>()
  return {
    getState: () => state,
    setState(update) {
      const patch = typeof update === 'function' ? update(state) : update
      state = { ...state, ...patch }
      for (const listener of listeners) listener()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

export const NO_FEATURES: BackendFeatures = {
  cards: false,
  twins: false,
  groups: false,
  questions: false,
  github: false,
}

/**
 * Fresh state. `payload.payload` and the ViewModel stay in memory only; the GitHub token is
 * memory only and cleared right after revoke. Only the twin "declined" flag is read back.
 */
export function initialState(): StoreState {
  return {
    payload: { raw: null, payload: null, error: null, expectedNonce: null, nickname: null },
    github: { status: 'idle', snapshot: null, token: null },
    quiz: { answers: {}, result: null },
    selections: { verdictIndex: null, question: null, questionToWall: false, selfMbti: null },
    backend: {
      base: null,
      origin: 'build',
      untrusted: false,
      confirmed: false,
      status: 'unknown',
      features: NO_FEATURES,
      githubClientId: null,
    },
    uploads: { items: [] },
    twin: {
      state:
        readItem('session', STORAGE_KEYS.twinDeclined) === '1'
          ? { status: 'declined' }
          : { status: 'not-joined' },
    },
  }
}

/** The app-wide store. */
export const store = createStore<StoreState>(initialState())

/** Patch one slice. */
export function updateSlice<K extends keyof StoreState>(
  key: K,
  patch: Partial<StoreState[K]> | ((slice: StoreState[K]) => Partial<StoreState[K]>),
): void {
  store.setState((state) => {
    const slice = state[key]
    const next = typeof patch === 'function' ? patch(slice) : patch
    return { [key]: { ...slice, ...next } }
  })
}

/**
 * Subscribe a component to part of the store. The selector must return something stable
 * (a slice or a primitive), not a freshly built object, or React re-renders forever.
 */
export function useStore<T>(selector: (state: StoreState) => T): T {
  return useSyncExternalStore(
    store.subscribe,
    () => selector(store.getState()),
    () => selector(store.getState()),
  )
}

// ---------------------------------------------------------------------------
// Payload string persistence (opt-in)

/**
 * Keep the pasted SC42 string across a reload, only when the user allowed it. It is their own
 * data and only goes to sessionStorage; the decoded payload and ViewModel never do.
 */
export function rememberPayloadRaw(raw: string | null, allowed: boolean): void {
  writeItem('session', STORAGE_KEYS.payloadRaw, allowed ? raw : null)
}

/** The string saved by rememberPayloadRaw, if any. The caller decodes it again. */
export function restorePayloadRaw(): string | null {
  return readItem('session', STORAGE_KEYS.payloadRaw)
}

// ---------------------------------------------------------------------------
// Twin opt-out

/** Remember "no thanks" for this session so replays skip the twin story. */
export function declineTwin(): void {
  writeItem('session', STORAGE_KEYS.twinDeclined, '1')
  store.setState({ twin: { state: { status: 'declined' } } })
}
