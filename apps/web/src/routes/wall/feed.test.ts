import { describe, expect, it } from 'vitest'

import {
  clampText,
  connectWall,
  EMPTY_WALL,
  MAX_TEXT,
  ORBIT_SIZE,
  parseQuestion,
  parseRetract,
  RECONNECT_MIN_MS,
  type StreamLike,
  type WallAction,
  type WallQuestion,
  wallReducer,
  type WallState,
} from './feed'

const q = (n: number, text = `question ${n}`): WallQuestion => ({
  id: `question${String(n).padStart(4, '0')}`,
  text,
})

function run(actions: WallAction[], from: WallState = EMPTY_WALL): WallState {
  return actions.reduce(wallReducer, from)
}

describe('parsing untrusted stream data', () => {
  it('accepts an ApprovedQuestion and clamps its text', () => {
    expect(parseQuestion({ id: 'abcdefghij', text: '  why\n\nnot  ', approved_at: 'x' })).toEqual({
      id: 'abcdefghij',
      text: 'why not',
    })
    const long = '問'.repeat(200)
    expect([...clampText(long)].length).toBe(MAX_TEXT)
  })

  it('rejects bad ids, missing text and non-objects', () => {
    for (const bad of [
      null,
      'x',
      { id: 'short', text: 'a' },
      { id: '../../etc/passwd', text: 'a' },
      { id: 'abcdefghij' },
      { id: 'abcdefghij', text: '   ' },
    ]) {
      expect(parseQuestion(bad)).toBeNull()
    }
    expect(parseRetract({ id: 'abcdefghij' })).toBe('abcdefghij')
    expect(parseRetract({ id: 1 })).toBeNull()
  })

  it('keeps markup as plain text (React escapes it on render)', () => {
    expect(parseQuestion({ id: 'abcdefghij', text: '<img src=x onerror=alert(1)>' })?.text).toBe(
      '<img src=x onerror=alert(1)>',
    )
  })
})

describe('wallReducer', () => {
  it('puts the first question in the middle and queues the rest', () => {
    const s = run([1, 2, 3].map((n) => ({ type: 'question', question: q(n) })))
    expect(s.hero?.id).toBe(q(1).id)
    expect(s.queue.map((x) => x.id)).toEqual([q(2).id, q(3).id])
    expect(
      wallReducer({ ...s, queue: [] }, { type: 'advance', onlyIfWaiting: true }).hero?.id,
    ).toBe(q(1).id)
  })

  it('ignores duplicates', () => {
    const s = run([
      { type: 'question', question: q(1) },
      { type: 'question', question: q(1) },
    ])
    expect(s.queue).toHaveLength(0)
  })

  it('advances the hero to the orbit, newest first, at most 12', () => {
    const actions: WallAction[] = []
    for (let n = 0; n < 20; n++) actions.push({ type: 'question', question: q(n) })
    for (let n = 0; n < 20; n++) actions.push({ type: 'advance' })
    const s = run(actions)
    expect(s.hero).toBeNull()
    expect(s.orbit).toHaveLength(ORBIT_SIZE)
    expect(s.orbit[0]?.id).toBe(q(19).id)
  })

  it('retract removes a question wherever it is', () => {
    let s = run([
      { type: 'question', question: q(1) },
      { type: 'question', question: q(2) },
      { type: 'question', question: q(3) },
      { type: 'advance' },
    ])
    expect(s.orbit[0]?.id).toBe(q(1).id)
    s = run(
      [
        { type: 'retract', id: q(1).id },
        { type: 'retract', id: q(2).id },
        { type: 'retract', id: q(3).id },
      ],
      s,
    )
    expect(s).toMatchObject({ hero: null, queue: [], orbit: [] })
    expect(s.gone).toEqual([q(3).id, q(2).id, q(1).id])
    expect(wallReducer(s, { type: 'retract', id: 'unknownid00' })).toBe(s)
  })

  it('reset rebuilds the wall from the approved list (newest first)', () => {
    const s = run([{ type: 'reset', questions: [q(5), q(4), q(3)] }])
    expect(s.hero?.id).toBe(q(5).id)
    expect(s.orbit.map((x) => x.id)).toEqual([q(4).id, q(3).id])
  })

  it('reset drops what was retracted while away and keeps the hero that is still approved', () => {
    const before = run([
      { type: 'reset', questions: [q(5), q(4), q(3)] },
      { type: 'question', question: q(6) },
    ])
    // q(4) was rejected while we were disconnected; q(7) was approved meanwhile.
    const after = wallReducer(before, { type: 'reset', questions: [q(7), q(6), q(5), q(3)] })
    expect(after.hero?.id).toBe(q(5).id)
    expect(after.queue.map((x) => x.id)).toEqual([q(6).id])
    expect(after.orbit.map((x) => x.id)).toEqual([q(7).id, q(3).id])
    expect(after.gone).toEqual([])
    // The hero itself retracted while away: it fades.
    expect(wallReducer(after, { type: 'reset', questions: [q(7)] }).gone).toEqual([q(5).id])
  })
})

class FakeStream implements StreamLike {
  onopen: ((e: Event) => void) | null = null
  onerror: ((e: Event) => void) | null = null
  closed = false
  listeners = new Map<string, ((e: MessageEvent<string>) => void)[]>()
  constructor(readonly url: string) {}
  addEventListener(type: string, fn: (e: MessageEvent<string>) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn])
  }
  emit(type: string, data: unknown) {
    for (const fn of this.listeners.get(type) ?? [])
      fn(new MessageEvent(type, { data: JSON.stringify(data) }))
  }
  close() {
    this.closed = true
  }
}

const flush = () => new Promise((r) => setTimeout(r, 0))

function harness(lists: unknown[][]) {
  const streams: FakeStream[] = []
  const timers: { fn: () => void; ms: number }[] = []
  const actions: WallAction[] = []
  let fetches = 0
  const stop = connectWall({
    base: 'https://api.test',
    dispatch: (a) => actions.push(a),
    fetchApproved: () => {
      const list = lists[Math.min(fetches++, lists.length - 1)]
      return list ? Promise.resolve(list) : Promise.reject(new Error('down'))
    },
    createStream: (url) => {
      const s = new FakeStream(url)
      streams.push(s)
      return s
    },
    setTimer: (fn, ms) => timers.push({ fn, ms }),
    clearTimer: () => undefined,
  })
  return { streams, timers, actions, stop, fetches: () => fetches }
}

describe('connectWall', () => {
  it('rebuilds from the list, then applies stream events (buffered until the list is in)', async () => {
    const h = harness([[{ id: q(1).id, text: 'one' }]])
    const s = h.streams[0]!
    expect(s.url).toBe('https://api.test/v1/questions/stream')
    s.emit('question', { id: q(2).id, text: 'two' })
    s.emit('retract', { id: q(1).id })
    expect(h.actions).toHaveLength(0)
    await flush()
    expect(h.actions.map((a) => a.type)).toEqual(['reset', 'question', 'retract'])
  })

  it('on error closes the stream, reconnects with backoff and resyncs from the list', async () => {
    const h = harness([[], [{ id: q(9).id, text: 'nine' }]])
    await flush()
    h.streams[0]!.onerror?.(new Event('error'))
    expect(h.streams[0]!.closed).toBe(true)
    expect(h.timers[0]?.ms).toBe(RECONNECT_MIN_MS)
    h.timers[0]!.fn()
    expect(h.streams).toHaveLength(2)
    await flush()
    expect(h.fetches()).toBe(2)
    const last = h.actions.at(-1)
    expect(last).toEqual({ type: 'reset', questions: [{ id: q(9).id, text: 'nine' }] })
    h.streams[1]!.onerror?.(new Event('error'))
    expect(h.timers[1]?.ms).toBe(RECONNECT_MIN_MS * 2)
  })

  it('applies the list even when the stream drops before the list answers', async () => {
    const h = harness([[{ id: q(3).id, text: 'three' }]])
    h.streams[0]!.emit('question', { id: q(4).id, text: 'four' })
    h.streams[0]!.onerror?.(new Event('error'))
    await flush()
    expect(h.actions.map((a) => a.type)).toEqual(['reset', 'question'])
  })

  it('falls back to the stream replay when the list fails, and ignores a stopped stream', async () => {
    const h = harness([])
    h.streams[0]!.emit('question', { id: q(1).id, text: 'one' })
    await flush()
    expect(h.actions).toEqual([{ type: 'question', question: { id: q(1).id, text: 'one' } }])
    h.stop()
    expect(h.streams[0]!.closed).toBe(true)
    h.streams[0]!.emit('question', { id: q(2).id, text: 'two' })
    expect(h.actions).toHaveLength(1)
  })
})
