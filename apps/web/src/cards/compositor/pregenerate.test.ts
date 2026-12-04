import type { CardSpec, CardTemplate } from '@unwrapped/model'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const compose = vi.fn<(...args: unknown[]) => Promise<Blob>>(() =>
  Promise.resolve(new Blob(['png'])),
)
vi.mock('./compose', () => ({ composeCard: (...a: unknown[]) => compose(...a) }))

const { clearCardCache, getCard, peekCard, pregenerate } = await import('./pregenerate')

const template = {
  kind: 'C',
  sizes: ['9x16'],
  fonts: () => [],
  draw: () => {},
} as unknown as CardTemplate
const spec = (n: number) =>
  ({ kind: 'C', data: { n }, utmContent: 'card-c' }) as unknown as CardSpec

beforeEach(() => {
  clearCardCache()
  compose.mockClear()
})

describe('pregenerate', () => {
  it('renders each card once, one per idle slot, then serves it from cache', async () => {
    const slots: (() => void)[] = []
    const idle = (cb: () => void) => slots.push(cb)
    const jobs = [1, 2].map((n) => ({ template, spec: spec(n), size: '9x16' as const }))
    const done = pregenerate(jobs, { idle })
    await vi.waitFor(() => expect(slots).toHaveLength(1))
    expect(compose).not.toHaveBeenCalled()
    slots[0]!()
    await vi.waitFor(() => expect(slots).toHaveLength(2))
    expect(compose).toHaveBeenCalledTimes(1)
    slots[1]!()
    await done
    expect(compose).toHaveBeenCalledTimes(2)
    expect(peekCard(jobs[0]!)).toBeDefined()
    await getCard(jobs[1]!)
    expect(compose).toHaveBeenCalledTimes(2)
  })

  it('stops when aborted', async () => {
    const ac = new AbortController()
    ac.abort()
    await pregenerate([{ template, spec: spec(3), size: '9x16' }], {
      signal: ac.signal,
      idle: (cb) => cb(),
    })
    expect(compose).not.toHaveBeenCalled()
  })

  it('does not cache a failed render', async () => {
    compose.mockImplementationOnce(() => Promise.reject(new Error('gl lost')))
    const job = { template, spec: spec(4), size: '9x16' as const }
    await expect(getCard(job)).rejects.toThrow()
    await vi.waitFor(() => expect(peekCard(job)).toBeUndefined())
    await getCard(job)
    expect(compose).toHaveBeenCalledTimes(2)
  })
})
