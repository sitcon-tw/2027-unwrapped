import type { StoryDefinition, StoryId, StoryProps, StoryServices } from '@unwrapped/model'
import type { MotionValue } from 'motion/react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ReducedMotionProvider } from '@/app/reduced-motion'

import { demoViewModel } from './demo/demo-vm'
import { StoryPlayer } from './story-player'
import { SHARE_SETTLE_MS } from './story-share'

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

/** The hidden next page is laid out once a switch has settled (P3): wait until it is. */
async function afterSwitchSettles() {
  await waitFor(() => expect(document.querySelector('[data-preload-laid-out]')).not.toBeNull(), {
    timeout: SHARE_SETTLE_MS + 2000,
  })
  await settle()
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
  delete window.__reducedMotion
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const services: StoryServices = {
  features: { cards: false, twins: false, questions: false, github: false },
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
    Component: ({ paused, active }: StoryProps) => (
      <p data-paused-prop={String(paused)} data-active={String(active)}>
        {id}
      </p>
    ),
    announce: () => `announce ${id}`,
    ...extra,
  }
}

const stories = [story('first-answer', 1), story('tech-age', 1), story('agent-lineup', 2)]

function mount(opts: { reduced?: boolean; list?: StoryDefinition[]; onClose?: () => void } = {}) {
  prefersReduced = opts.reduced ?? false
  window.__reducedMotion = opts.reduced ? true : undefined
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

  it('ignores the system reduced-motion preference', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
    render(
      <ReducedMotionProvider>
        <span />
      </ReducedMotionProvider>,
    )
    expect(document.documentElement.hasAttribute('data-reduced-motion')).toBe(false)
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

  it('moves focus into the player and restores it on unmount', async () => {
    const button = document.createElement('button')
    document.body.append(button)
    button.focus()
    const p = mount()
    // In a task of its own after the open (P3).
    await waitFor(() => expect(document.activeElement).toBe(p.root()))
    p.unmount()
    expect(document.activeElement).toBe(button)
    button.remove()
  })

  it('marks the pre-mounted next story inactive and activates it when shown', async () => {
    const p = mount()
    const doc = p.container.ownerDocument
    const activeOf = (selector: string) =>
      doc.querySelector(`${selector} [data-active]`)?.getAttribute('data-active') ?? null

    // Mounted with the switch, out of layout until it has settled (P3).
    expect(doc.querySelector('[data-preload="first-answer"]')?.classList).toContain('hidden')
    await afterSwitchSettles()
    expect(doc.querySelector('[data-preload="first-answer"]')?.classList).toContain('invisible')
    // On the act card, the first story is mounted invisibly but is not active.
    expect(doc.querySelector('[data-preload="first-answer"]')).not.toBeNull()
    expect(activeOf('[data-preload="first-answer"]')).toBe('false')

    fireEvent.keyDown(window, { key: 'ArrowRight' })
    await settle()
    expect(activeOf('[data-page="first-answer"]')).toBe('true')
    expect(doc.querySelector('[data-preload-laid-out]')).toBeNull()
    await afterSwitchSettles()
    // The story after it is now the pre-mounted one, still inactive.
    expect(activeOf('[data-preload="tech-age"]')).toBe('false')

    fireEvent.keyDown(window, { key: 'ArrowRight' })
    await settle()
    expect(activeOf('[data-page="tech-age"]')).toBe('true')
    // A page that is still leaving is never active.
    const leaving = activeOf('[data-page="first-answer"]')
    expect(leaving === null || leaving === 'false').toBe(true)
  })

  it('holds the bar still on an interactive story and breathes only after 8s', async () => {
    const interactive = story('anger-reasons', 2, { duration: 'interactive' })
    const p = mount({ list: [interactive] })
    frames(1700)
    await settle()
    expect(p.item()).toBe('anger-reasons')
    expect(p.root().hasAttribute('data-waiting')).toBe(true)
    // 8s counts from the story's start on the JS clock.
    frames(7800)
    await settle()
    expect(p.root().hasAttribute('data-breathing')).toBe(false)
    frames(300)
    await settle()
    expect(p.root().hasAttribute('data-breathing')).toBe(true)
  })

  describe('hold (StoryProps.hold)', () => {
    /** A story with buttons that hold and release the clock. */
    const holding = (id: StoryId) =>
      story(id, 1, {
        Component: ({ hold, active }: StoryProps) => (
          <div data-active={String(active)}>
            <button type="button" onClick={() => hold?.(true)}>
              hold {id}
            </button>
            <button type="button" onClick={() => hold?.(false)}>
              release {id}
            </button>
          </div>
        ),
      })

    async function onFirst(
      list = [holding('first-answer'), holding('tech-age'), story('agent-lineup', 2)],
    ) {
      const p = mount({ list })
      frames(1650)
      await settle()
      expect(p.item()).toBe('first-answer')
      return p
    }

    it('pauses the clock while held and resumes on release', async () => {
      const p = await onFirst()
      fireEvent.click(screen.getByRole('button', { name: 'hold first-answer' }))
      await settle()
      expect(p.root().hasAttribute('data-paused')).toBe(true)
      frames(10_000)
      await settle()
      expect(p.item()).toBe('first-answer')
      fireEvent.click(screen.getByRole('button', { name: 'release first-answer' }))
      await settle()
      expect(p.root().hasAttribute('data-paused')).toBe(false)
      frames(6100)
      await settle()
      expect(p.item()).toBe('tech-age')
    })

    it('is released when the story stops being current', async () => {
      const p = await onFirst()
      fireEvent.click(screen.getByRole('button', { name: 'hold first-answer' }))
      await settle()
      fireEvent.keyDown(window, { key: 'ArrowRight' })
      await settle()
      expect(p.item()).toBe('tech-age')
      expect(p.root().hasAttribute('data-paused')).toBe(false)
      frames(6100)
      await settle()
      // tech-age ran its 6s: the player moved on instead of staying held.
      expect(p.item()).toBe('act-2')
    })

    it('ignores holds from a story that is not current', async () => {
      const p = await onFirst()
      await afterSwitchSettles()
      // The pre-mounted next story's button is inert in the DOM; call it anyway.
      const pre = document.querySelector('[data-preload] button') as HTMLButtonElement
      expect(pre.textContent).toBe('hold tech-age')
      act(() => pre.click())
      await settle()
      expect(p.root().hasAttribute('data-paused')).toBe(false)
    })

    it('never resumes a pause the user made', async () => {
      const p = await onFirst()
      fireEvent.click(screen.getByRole('button', { name: 'hold first-answer' }))
      fireEvent.keyDown(window, { key: ' ' })
      await settle()
      fireEvent.click(screen.getByRole('button', { name: 'release first-answer' }))
      await settle()
      // Still paused by the user.
      expect(p.root().hasAttribute('data-paused')).toBe(true)
      frames(8000)
      await settle()
      expect(p.item()).toBe('first-answer')
      // And the user's resume does not override a hold either.
      fireEvent.click(screen.getByRole('button', { name: 'hold first-answer' }))
      fireEvent.keyDown(window, { key: ' ' })
      await settle()
      expect(p.root().hasAttribute('data-paused')).toBe(true)
      fireEvent.click(screen.getByRole('button', { name: 'release first-answer' }))
      await settle()
      expect(p.root().hasAttribute('data-paused')).toBe(false)
    })

    it('releases on unmount', async () => {
      const p = await onFirst()
      fireEvent.click(screen.getByRole('button', { name: 'hold first-answer' }))
      await settle()
      expect(() => p.unmount()).not.toThrow()
    })
  })
})

describe('advanceNow (StoryProps.advanceNow)', () => {
  /** A story with a button that calls advanceNow, and one that answers normally. */
  const advancing = (id: StoryId, act: 1 | 2, extra: Partial<StoryDefinition> = {}) =>
    story(id, act, {
      Component: (props: StoryProps) => (
        <div data-active={String(props.active)}>
          <button type="button" onClick={() => props.advanceNow?.()}>
            advance {id}
          </button>
          <button type="button" onClick={() => props.onInteractiveDone()}>
            answer {id}
          </button>
        </div>
      ),
      ...extra,
    })

  it('skips the reveal and goes straight to the next story', async () => {
    const list = [advancing('first-answer', 1, { duration: 'interactive' }), story('tech-age', 1)]
    const p = mount({ list })
    frames(1650 + 2000)
    await settle()
    expect(p.item()).toBe('first-answer')
    fireEvent.click(screen.getByRole('button', { name: 'advance first-answer' }))
    await settle()
    // No 4.4s reveal: the next story is on screen at once.
    expect(p.item()).toBe('tech-age')
    // And the skipped story did not push the player one page further later on.
    frames(5000)
    await settle()
    expect(p.item()).toBe('tech-age')
  })

  it('keeps the reveal for a normal answer', async () => {
    const list = [advancing('first-answer', 1, { duration: 'interactive' }), story('tech-age', 1)]
    const p = mount({ list })
    frames(1650 + 2000)
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'answer first-answer' }))
    frames(4000)
    await settle()
    expect(p.item()).toBe('first-answer')
    frames(500)
    await settle()
    expect(p.item()).toBe('tech-age')
  })

  it('ends the player once when the last story calls it twice', async () => {
    const p = mount({ list: [advancing('first-answer', 1, { duration: 'interactive' })] })
    frames(1650 + 2000)
    await settle()
    const advance = screen.getByRole('button', { name: 'advance first-answer' })
    fireEvent.click(advance)
    fireEvent.click(advance)
    await settle()
    frames(500)
    await settle()
    expect(p.onClose).toHaveBeenCalledOnce()
  })

  it('does nothing when the story is not the one on screen', async () => {
    const list = [advancing('first-answer', 1), advancing('tech-age', 1), story('time-machine', 1)]
    const p = mount({ list })
    frames(1650)
    await settle()
    expect(p.item()).toBe('first-answer')
    await afterSwitchSettles()
    // The pre-mounted next story is inert in the DOM; call it anyway.
    const pre = document.querySelector('[data-preload] button') as HTMLButtonElement
    expect(pre.textContent).toBe('advance tech-age')
    act(() => pre.click())
    await settle()
    expect(p.item()).toBe('first-answer')
  })

  it("uses the story's own intro length", async () => {
    let progress: MotionValue<number> | null = null
    const list = [
      story('first-answer', 1, {
        duration: 'interactive',
        interactive: { introMs: 4400 },
        Component: (props: StoryProps) => {
          if (props.active) progress = props.progress
          return null
        },
      }),
    ]
    mount({ list })
    frames(1650)
    await settle()
    const at = () => progress?.get() ?? Number.NaN
    frames(2200)
    // Halfway through a 4.4s intro, not yet holding at the split (0.5) as the 2s default would.
    expect(at()).toBeGreaterThan(0.2)
    expect(at()).toBeLessThan(0.3)
    frames(2400)
    expect(at()).toBeCloseTo(0.5, 2)
  })
})
