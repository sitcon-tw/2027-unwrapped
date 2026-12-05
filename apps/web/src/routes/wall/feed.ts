// The question wall's data: approved questions from the SSE stream, kept in a small pure
// state, plus the connection that keeps it fed (storyboard O1, C7 spec).
//
// Stream contract (docs/contracts/openapi.yaml, /v1/questions/stream):
// - `event: question`, `id: <id>`, `data: ApprovedQuestion` -> add it to the wall.
// - `event: retract`, no `id:` line, `data: {"id": "<id>"}` -> remove it at once.
// A retract sent while we were disconnected is not replayed, so every (re)connect rebuilds the
// wall from GET /v1/questions/approved, the server's current approved list, and the stream
// events that arrive meanwhile are merged on top of it.

/** Longest question shown, in graphemes (storyboard O1). */
export const MAX_TEXT = 80
/** Older questions on the orbits around the black hole. */
export const ORBIT_SIZE = 12
/** Wait before reconnecting after the stream drops: 2 s, doubling up to 30 s. */
export const RECONNECT_MIN_MS = 2_000
export const RECONNECT_MAX_MS = 30_000
/** A Retry-After longer than this is not believed (a broken header must not park the wall). */
export const RETRY_AFTER_MAX_MS = 10 * 60_000

const ID = /^[A-Za-z0-9_-]{10,22}$/

export interface WallQuestion {
  id: string
  /** Untrusted user text, cut to MAX_TEXT graphemes. React escapes it when rendered. */
  text: string
}

const segmenter = new Intl.Segmenter('zh-Hant-TW', { granularity: 'grapheme' })

/** Trim, collapse whitespace and cut to MAX_TEXT graphemes. */
export function clampText(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  const parts = Array.from(segmenter.segment(flat), (s) => s.segment)
  return parts.length <= MAX_TEXT ? flat : `${parts.slice(0, MAX_TEXT - 1).join('')}…`
}

/** An ApprovedQuestion from untrusted JSON, or null. */
export function parseQuestion(raw: unknown): WallQuestion | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  if (typeof r.id !== 'string' || !ID.test(r.id) || typeof r.text !== 'string') return null
  const text = clampText(r.text)
  return text ? { id: r.id, text } : null
}

/** A QuestionRetract's id from untrusted JSON, or null. */
export function parseRetract(raw: unknown): string | null {
  if (typeof raw !== 'object' || raw === null) return null
  const id = (raw as Record<string, unknown>).id
  return typeof id === 'string' && ID.test(id) ? id : null
}

function parseJson(data: string): unknown {
  try {
    return JSON.parse(data) as unknown
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// State

/**
 * `hero` is the question in the middle; `queue` waits for its turn there (oldest first);
 * `orbit` holds the previous ones, newest first, at most ORBIT_SIZE.
 */
export interface WallState {
  hero: WallQuestion | null
  queue: WallQuestion[]
  orbit: WallQuestion[]
  /** Recently retracted ids (also heroes a resync dropped): they fade out instead of shrinking. */
  gone: string[]
}

export const EMPTY_WALL: WallState = { hero: null, queue: [], orbit: [], gone: [] }

const GONE_KEEP = 32
const remember = (gone: string[], id: string) =>
  [id, ...gone.filter((g) => g !== id)].slice(0, GONE_KEEP)

export type WallAction =
  /** A live question: it waits in the queue for the middle. */
  | { type: 'question'; question: WallQuestion }
  | { type: 'retract'; id: string }
  /**
   * The hero's time is up: it moves to the orbits and the next queued one takes the middle.
   * With `onlyIfWaiting`, nothing happens unless someone is queued.
   */
  | { type: 'advance'; onlyIfWaiting?: boolean }
  /**
   * The server's approved list, newest first. Replaces the wall: no fanfare for what is already
   * approved. The newest stays in the middle when it was there; queued ones not in the list
   * are dropped (retracted while we were away), the rest keep waiting.
   */
  | { type: 'reset'; questions: WallQuestion[] }

function ids(state: WallState): Set<string> {
  const all = new Set(state.orbit.map((q) => q.id))
  for (const q of state.queue) all.add(q.id)
  if (state.hero) all.add(state.hero.id)
  return all
}

export function wallReducer(state: WallState, action: WallAction): WallState {
  switch (action.type) {
    case 'question': {
      if (ids(state).has(action.question.id)) return state
      if (!state.hero) return { ...state, hero: action.question }
      return { ...state, queue: [...state.queue, action.question] }
    }
    case 'retract': {
      const { id } = action
      if (!ids(state).has(id)) return state
      return {
        hero: state.hero?.id === id ? null : state.hero,
        queue: state.queue.filter((q) => q.id !== id),
        orbit: state.orbit.filter((q) => q.id !== id),
        gone: remember(state.gone, id),
      }
    }
    case 'advance': {
      if (action.onlyIfWaiting && state.queue.length === 0) return state
      const [next = null, ...rest] = state.queue
      const orbit = state.hero ? [state.hero, ...state.orbit] : state.orbit
      return { ...state, hero: next, queue: rest, orbit: orbit.slice(0, ORBIT_SIZE) }
    }
    case 'reset': {
      const listed = new Map(action.questions.map((q) => [q.id, q]))
      const queue = state.queue.filter((q) => listed.has(q.id))
      const waiting = new Set(queue.map((q) => q.id))
      const shown = action.questions.filter((q) => !waiting.has(q.id))
      const heroKept = state.hero && listed.has(state.hero.id) ? state.hero : null
      const hero = heroKept ?? (state.hero || state.orbit.length > 0 ? null : (shown[0] ?? null))
      const orbit = shown.filter((q) => q.id !== hero?.id).slice(0, ORBIT_SIZE)
      const dropped = state.hero && !heroKept ? remember(state.gone, state.hero.id) : state.gone
      return { hero, queue, orbit, gone: dropped }
    }
  }
}

/** A hero stays 10 s (storyboard O1), or 4 s when others are waiting their turn. */
export const HERO_MS = 10_000
export const HERO_BUSY_MS = 4_000

// ---------------------------------------------------------------------------
// Connection

/** EventSource.CLOSED: the browser gave up and will not retry on its own. */
const CLOSED = 2

/** The few EventSource members the wall uses (a fake stands in for it in tests). */
export interface StreamLike {
  /** 0 connecting, 1 open, 2 closed (absent in fakes: treated as closed after an error). */
  readonly readyState?: number
  addEventListener(type: string, listener: (event: MessageEvent<string>) => void): void
  onopen: ((event: Event) => void) | null
  onerror: ((event: Event) => void) | null
  close(): void
}

export interface WallSourceOptions {
  /** Base of the backend (origin + path), e.g. https://api.example. */
  base: string
  dispatch: (action: WallAction) => void
  /** GET /v1/questions/approved?limit=50 items, newest first; rejects on failure. */
  fetchApproved: () => Promise<unknown[]>
  createStream?: (url: string) => StreamLike
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (handle: unknown) => void
  /**
   * Asked when a stream is refused before it opened (EventSource hides the status and headers
   * of a non-200 answer): the server's Retry-After in ms, or null when unknown.
   */
  probeRetryAfter?: (url: string) => Promise<number | null>
}

/**
 * A Retry-After header value in ms: delta-seconds or an HTTP date. Null when absent, malformed
 * or in the past; at most RETRY_AFTER_MAX_MS.
 */
export function parseRetryAfter(value: string | null, now = Date.now()): number | null {
  if (value === null) return null
  const v = value.trim()
  const ms = /^\d+$/.test(v) ? Number(v) * 1000 : Date.parse(v) - now
  if (!Number.isFinite(ms) || ms <= 0) return null
  return Math.min(ms, RETRY_AFTER_MAX_MS)
}

/**
 * Ask the stream URL once more, by fetch, to read what EventSource cannot: a refusal's
 * Retry-After (the API sends 503 + Retry-After when its stream caps are hit, and exposes the
 * header to CORS). The body is never read: the request is aborted as soon as headers arrive,
 * so a stream that happens to be accepted now is dropped at once and the reconnect opens it.
 */
export async function probeRetryAfter(url: string): Promise<number | null> {
  const ctl = new AbortController()
  try {
    const res = await fetch(url, {
      headers: { accept: 'text/event-stream' },
      cache: 'no-store',
      credentials: 'omit',
      signal: ctl.signal,
    })
    return res.ok ? null : parseRetryAfter(res.headers.get('retry-after'))
  } catch {
    return null
  } finally {
    ctl.abort()
  }
}

/**
 * Keep the wall connected. Every connection is a fresh EventSource: a lost one is closed and
 * replaced after a backoff, and each open rebuilds the wall from the approved list (so
 * retracts missed while away are applied) before the stream adds what is new. Nothing is
 * shown on errors (storyboard O1: keep the last frame, reconnect quietly). Returns stop().
 */
export function connectWall(opts: WallSourceOptions): () => void {
  const createStream = opts.createStream ?? ((url: string) => new EventSource(url))
  const setTimer = opts.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms))
  const clearTimer =
    opts.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>))
  const probe = opts.probeRetryAfter ?? probeRetryAfter
  const url = `${opts.base}/v1/questions/stream`

  let stopped = false
  let stream: StreamLike | null = null
  let timer: unknown = null
  let delay = RECONNECT_MIN_MS
  /**
   * Generation of the current connection, bumped only when a new one opens (or on stop): the
   * list of a connection that already dropped still applies until the next one starts.
   */
  let generation = 0

  const resync = (gen: number) => {
    // Stream events that arrive before the list answers are buffered and replayed on top.
    const pending: WallAction[] = []
    let synced = false
    const apply = (action: WallAction) => {
      if (gen !== generation || stopped) return
      if (synced) opts.dispatch(action)
      else pending.push(action)
    }
    opts.fetchApproved().then(
      (items) => {
        if (gen !== generation || stopped) return
        const questions = items.map(parseQuestion).filter((q): q is WallQuestion => q !== null)
        opts.dispatch({ type: 'reset', questions })
        synced = true
        for (const a of pending.splice(0)) opts.dispatch(a)
      },
      () => {
        // No list (older backend, or it failed): the stream's own replay fills the wall.
        if (gen !== generation || stopped) return
        synced = true
        for (const a of pending.splice(0)) opts.dispatch(a)
      },
    )
    return apply
  }

  const open = () => {
    if (stopped) return
    const gen = ++generation
    const s = createStream(url)
    stream = s
    const apply = resync(gen)
    s.addEventListener('question', (e) => {
      const q = parseQuestion(parseJson(String(e.data)))
      if (q) apply({ type: 'question', question: q })
    })
    s.addEventListener('retract', (e) => {
      const id = parseRetract(parseJson(String(e.data)))
      if (id) apply({ type: 'retract', id })
    })
    let opened = false
    s.onopen = () => {
      opened = true
      delay = RECONNECT_MIN_MS
    }
    let failed = false
    s.onerror = () => {
      if (failed || gen !== generation || stopped) return
      failed = true
      // Refused before it opened (e.g. 503 over the stream caps): EventSource has closed for
      // good and never retries a non-200, so the wall must. Only then is Retry-After worth a look.
      const refused = !opened && (s.readyState ?? CLOSED) === CLOSED
      // Close it ourselves: the next connection starts fresh and resyncs from the list.
      s.close()
      stream = null
      const backoff = delay
      delay = Math.min(delay * 2, RECONNECT_MAX_MS)
      if (!refused) {
        timer = setTimer(open, backoff)
        return
      }
      void probe(url).then(
        (retryAfter) => {
          if (gen !== generation || stopped) return
          timer = setTimer(open, retryAfter ?? backoff)
        },
        () => {
          if (gen !== generation || stopped) return
          timer = setTimer(open, backoff)
        },
      )
    }
  }

  open()
  return () => {
    stopped = true
    generation++
    stream?.close()
    stream = null
    if (timer !== null) clearTimer(timer)
  }
}
