import { optinCopy } from '@unwrapped/content/copy/optin'
import type { StoryServices, TwinState } from '@unwrapped/model'
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ReducedMotionProvider } from '@/app/reduced-motion'
import { fixtureViewModel } from '@/routes/story/lab/fixtures'
import { StoryPlayer } from '@/stories/engine/story-player'

import { mockServices } from '../test-utils'
import { universeTwinStory } from './index'

// Deterministic frames, as in the player's own tests: rAF runs only when told.
let now = 0
let queue: FrameRequestCallback[] = []

function frames(ms: number, hz = 60) {
  const step = 1000 / hz
  const end = now + ms
  while (now < end) {
    now += step
    const run = queue
    queue = []
    act(() => run.forEach((cb) => cb(now)))
  }
}

async function settle() {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

beforeEach(() => {
  now = 0
  queue = []
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    queue.push(cb)
    return queue.length
  })
  vi.stubGlobal('cancelAnimationFrame', () => {})
  vi.stubGlobal(
    'matchMedia',
    (query: string) =>
      ({
        matches: false,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
  window.history.replaceState(null, '')
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const vm = fixtureViewModel('full')

/** The player on 2.6 alone, past the CONNECT card. */
async function mountTwin(services: StoryServices) {
  const onEnd = vi.fn()
  const utils = render(
    <ReducedMotionProvider>
      <StoryPlayer
        stories={[universeTwinStory]}
        vm={vm}
        services={services}
        onClose={vi.fn()}
        onEnd={onEnd}
      />
    </ReducedMotionProvider>,
  )
  const root = () => utils.container.ownerDocument.querySelector('[data-story-player]')!
  frames(1700)
  await settle()
  frames(100)
  expect(root().getAttribute('data-item')).toBe('universe-twin')
  return { ...utils, root, onEnd }
}

const matched: TwinState = {
  status: 'matched',
  id: 't1',
  match: { city: 'TXG', giftCommand: 1, similarity: 912 },
}

describe('2.6 in the player: an already-joined twin plays through', () => {
  const waiting: TwinState = { status: 'waiting', id: 't1' }
  it.each([
    ['waiting', waiting, 5000],
    ['matched', matched, 7000],
  ])(
    '%s: no question, plays its storyboard length and the player moves on',
    async (_, twin, ms) => {
      const { root, onEnd } = await mountTwin(mockServices({ twin }).services)
      // Not left waiting for an answer.
      frames(100)
      expect(root().hasAttribute('data-waiting')).toBe(false)
      // Storyboard 2.6: B 5s, C 7s (from the first tick, when it answers itself).
      frames(ms - 400)
      await settle()
      expect(onEnd).not.toHaveBeenCalled()
      frames(600)
      await settle()
      expect(onEnd).toHaveBeenCalledTimes(1)
    },
  )

  it('declined from the invitation: the player moves on at once, no reveal', async () => {
    const mock = mockServices()
    const { container, onEnd } = await mountTwin(mock.services)
    frames(1500)
    const decline = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === optinCopy.decline.text,
    )!
    fireEvent.click(decline)
    await settle()
    expect(mock.declineTwin).toHaveBeenCalledTimes(1)
    expect(onEnd).toHaveBeenCalledTimes(1)
  })

  it('joined from the invitation: 18+, a city, join, then the player moves on', async () => {
    const mock = mockServices()
    const { container, root, onEnd } = await mountTwin(mock.services)
    frames(1500)
    expect(root().getAttribute('data-waiting')).toBe('true')
    fireEvent.click(container.querySelector('[data-twin-adult]')!)
    fireEvent.change(container.querySelector('[data-twin-city]')!, { target: { value: 'TPE' } })
    const join = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === optinCopy.twinJoin.text,
    )!
    await act(async () => {
      fireEvent.click(join)
      await Promise.resolve()
    })
    expect(mock.joinTwin).toHaveBeenCalledTimes(1)
    // The mock services keep their twin state, so the page has no B to end early: the whole
    // 7s reveal plays.
    frames(7100)
    await settle()
    expect(onEnd).toHaveBeenCalledTimes(1)
  })

  it('stays on the invitation until answered', async () => {
    const { root, onEnd } = await mountTwin(mockServices().services)
    frames(12000)
    expect(root().getAttribute('data-item')).toBe('universe-twin')
    expect(onEnd).not.toHaveBeenCalled()
  })
})
