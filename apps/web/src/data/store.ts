import {
  type BackendFeatures,
  type GitHubSnapshot,
  type MemoryReport,
  mergeWebExport,
  type Payload,
  type StoreState,
} from '@unwrapped/model'
import { useMemo, useSyncExternalStore } from 'react'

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
    payload: {
      raw: null,
      payload: null,
      error: null,
      expectedNonce: null,
      nickname: null,
    },
    webai: { exportPayload: null, exportSummary: null, memory: null },
    github: { status: 'idle', snapshot: null, via: null, token: null, identityTicket: null },
    selections: { verdictIndex: null, question: null, questionToWall: false },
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

/** What the view-model is built from: every source of the year the person gave. */
export interface YearInputs {
  /** The collector's payload with a web chat export folded in (mergeWebExport). */
  payload: Payload | null
  github: GitHubSnapshot | null
  memory: MemoryReport | null
  /** The payload's agent data includes a web chat export. */
  webExport: boolean
  /**
   * The payload came from the collector (the prompt's nonce applies). A web export alone has
   * nonce 0: checking it against the prompt's nonce would flag a mismatch that is not one.
   */
  collector: boolean
}

/** The year's inputs, or null when there is nothing to show. */
export function yearInputs(
  payload: Payload | null,
  exportPayload: Payload | null,
  github: GitHubSnapshot | null,
  memory: MemoryReport | null,
): YearInputs | null {
  const merged = mergeWebExport(payload, exportPayload)
  if (!merged && !github && !memory) return null
  return {
    payload: merged,
    github,
    memory,
    webExport: exportPayload !== null,
    collector: payload !== null,
  }
}

/** `yearInputs` from the store as it is now (non-React callers). */
export function currentYearInputs(state: StoreState = store.getState()): YearInputs | null {
  return yearInputs(
    state.payload.payload,
    state.webai.exportPayload,
    state.github.snapshot,
    state.webai.memory,
  )
}

/**
 * Whether there is a year to show, and from what: a decoded payload, a web chat export, the
 * web AI's memory or the GitHub snapshot, any of them alone. Story, cards and the card
 * pre-render all ask this, so they agree on when to send someone home.
 */
export function useYearInputs(): YearInputs | null {
  const payload = useStore((s) => s.payload.payload)
  const exportPayload = useStore((s) => s.webai.exportPayload)
  const github = useStore((s) => s.github.snapshot)
  const memory = useStore((s) => s.webai.memory)
  return useMemo(
    () => yearInputs(payload, exportPayload, github, memory),
    [payload, exportPayload, github, memory],
  )
}

/**
 * True while the page holds personal data in memory (year data, GitHub data, token or identity
 * ticket, upload credentials, a joined twin, a typed question). GTM must not load
 * then, even on an allowlisted route. Web Storage is checked separately (sessionHoldsFlowData).
 */
export function holdsPersonalData(state: StoreState = store.getState()): boolean {
  return (
    state.payload.raw !== null ||
    state.payload.payload !== null ||
    state.webai.exportPayload !== null ||
    state.webai.memory !== null ||
    state.github.snapshot !== null ||
    state.github.token !== null ||
    state.github.identityTicket !== null ||
    state.uploads.items.length > 0 ||
    'id' in state.twin.state ||
    state.selections.question !== null
  )
}
