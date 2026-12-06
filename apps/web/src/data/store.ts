import type { BackendFeatures, StoreState } from '@unwrapped/model'
import { useSyncExternalStore } from 'react'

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
  githubLookup: false,
}

/**
 * Fresh state. Nothing is read back from storage: the payload, uploads, twin and GitHub
 * token live in memory only and are lost on reload, on purpose (PLAN-impl §2.5).
 */
export function initialState(): StoreState {
  return {
    payload: { raw: null, payload: null, error: null, expectedNonce: null, nickname: null },
    github: { status: 'idle', snapshot: null, token: null, identityTicket: null },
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
    twin: { state: { status: 'not-joined' } },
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
// Twin opt-out

/** Remember "no thanks" for this page lifetime so replays skip the twin story. */
export function declineTwin(): void {
  store.setState({ twin: { state: { status: 'declined' } } })
}

/**
 * True while the page holds personal data in memory (year data, GitHub data, token or identity
 * ticket, upload credentials, a joined twin, quiz answers, a typed question). GTM must not load
 * then, even on an allowlisted route. Web Storage is checked separately (sessionHoldsFlowData).
 */
export function holdsPersonalData(state: StoreState = store.getState()): boolean {
  return (
    state.payload.raw !== null ||
    state.payload.payload !== null ||
    state.github.snapshot !== null ||
    state.github.token !== null ||
    state.github.identityTicket !== null ||
    state.uploads.items.length > 0 ||
    'id' in state.twin.state ||
    Object.keys(state.quiz.answers).length > 0 ||
    state.quiz.result !== null ||
    state.selections.question !== null
  )
}
