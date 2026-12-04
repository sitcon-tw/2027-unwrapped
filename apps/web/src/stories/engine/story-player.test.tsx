import type { StoryDefinition, StoryId, StoryProps, StoryServices } from '@unwrapped/model'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ReducedMotionProvider } from '@/app/reduced-motion'

import { demoViewModel } from './demo/demo-vm'
import { StoryPlayer } from './story-player'

// ── Deterministic frames: rAF callbacks run only when the test says so ─────
let now = 0
let queue: FrameRequestCallback[] = []
let prefersReduced = false

function frames(ms: number, hz = 120) {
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
  // Let prepare() promises and React updates flush.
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
  prefersReduced = false
  vi.stubGlobal(
    'matchMedia',
    (query: string) =>
      ({
        matches: prefersReduced,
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

const services: StoryServices = {
  features: { cards: false, twins: false, groups: false, questions: false, github: false },
  backendStatus: 'offline',
  twin: { status: 'not-joined' },
  joinTwin: () => Promise.resolve({ status: 'not-joined' }),
  declineTwin: () => {},
  refreshTwin: () => Promise.resolve({ status: 'not-joined' }),
}

function story(id: StoryId, act: 1 | 2, extra: Partial<StoryDefinition> = {}): StoryDefinition {
  return {
    id,
    act,
    duration: 6000,
    available: () => true,
    scene: () => {
      throw new Error('no universe in this test')
    },
    prepare: () => Promise.resolve(),
    Component: ({ paused }: StoryProps) => <p data-paused-prop={String(paused)}>{id}</p>,
    announce: () => `announce ${id}`,
    ...extra,
  }
}

const stories = [story('first-answer', 1), story('tech-age', 1), story('agent-lineup', 2)]

function mount(opts: { reduced?: boolean; list?: StoryDefinition[]; onClose?: () => void } = {}) {
  prefersReduced = opts.reduced ?? false
  const onClose = opts.onClose ?? vi.fn()
  const player = (
    <StoryPlayer
      stories={opts.list ?? stories}
      vm={demoViewModel}
      services={services}
      onClose={onClose}
    />
  )
  const utils = render(<ReducedMotionProvider>{player}</ReducedMotionProvider>)
  const root = () => utils.container.ownerDocument.querySelector('[data-story-player]')!
  return { ...utils, onClose, root, item: () => root().getAttribute('data-item') }
}

describe('StoryPlayer', () => {
  it('plays the act card for 1.6s, then each story for its duration', async () => {
    const p = mount()
    expect(p.item()).toBe('act-1')
    frames(1550)
    expect(p.item()).toBe('act-1')
    frames(100)
    await settle()
    expect(p.item()).toBe('first-answer')
    frames(5900)
    await settle()
    expect(p.item()).toBe('first-answer')
    frames(150)
    await settle()
    expect(p.item()).toBe('tech-age')
  })

  it('does not speed up under reduced motion', async () => {
    const p = mount({ reduced: true })
    expect(document.documentElement.hasAttribute('data-reduced-motion')).toBe(true)
    frames(1650)
    await settle()
    expect(p.item()).toBe('first-answer')
    frames(3000)
    await settle()
    expect(p.item()).toBe('first-answer')
  })

  it('navigates with the arrow keys and pauses with space', async () => {
    const p = mount()
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    await settle()
    expect(p.item()).toBe('first-answer')
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    await settle()
    expect(p.item()).toBe('tech-age')
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    await settle()
    expect(p.item()).toBe('first-answer')

    fireEvent.keyDown(window, { key: ' ' })
    expect(p.root().hasAttribute('data-paused')).toBe(true)
    frames(10_000)
    await settle()
    expect(p.item()).toBe('first-answer')
    expect(screen.getByText('first-answer').getAttribute('data-paused-prop')).toBe('true')
    fireEvent.keyDown(window, { key: ' ' })
    expect(p.root().hasAttribute('data-paused')).toBe(false)
  })

  it('announces the current story through aria-live', async () => {
    const p = mount()
    const live = p.root().querySelector('[aria-live="polite"]')!
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    await settle()
    expect(live.textContent).toBe('announce first-answer')
  })

  it('skips a story that throws and keeps playing', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const Broken = () => {
      throw new Error('boom')
    }
    const list = [
      story('first-answer', 1),
      story('tech-age', 1, { Component: Broken }),
      story('time-machine', 1),
    ]
    const p = mount({ list })
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    await settle()
    expect(p.item()).toBe('first-answer')
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    await settle()
    await settle()
    expect(p.item()).toBe('time-machine')
    expect(error).toHaveBeenCalled()
  })

  it('does not wait more than 300ms for prepare()', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const slow = story('tech-age', 1, { prepare: () => new Promise(() => {}) })
    const p = mount({ list: [story('first-answer', 1), slow] })
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    await settle()
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    await settle()
    expect(p.item()).toBe('first-answer')
    await act(async () => {
      vi.advanceTimersByTime(300)
      await Promise.resolve()
    })
    await settle()
    expect(p.item()).toBe('tech-age')
    vi.useRealTimers()
  })

  it('pushes one history entry and closes on Escape through history', async () => {
    const before = window.history.length
    const onClose = vi.fn()
    mount({ onClose })
    expect(window.history.length).toBe(before + 1)
    const popped = new Promise((resolve) =>
      window.addEventListener('popstate', resolve, { once: true }),
    )
    fireEvent.keyDown(window, { key: 'Escape' })
    await popped
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('moves focus into the player and restores it on unmount', () => {
    const button = document.createElement('button')
    document.body.append(button)
    button.focus()
    const p = mount()
    expect(document.activeElement).toBe(p.root())
    p.unmount()
    expect(document.activeElement).toBe(button)
    button.remove()
  })
})
