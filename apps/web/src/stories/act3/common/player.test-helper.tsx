// Test-only: mount the StoryPlayer on act 3 stories with deterministic frames.
import type { StoryDefinition, StoryServices, ViewModel } from '@unwrapped/model'
import { act, render } from '@testing-library/react'
import { vi } from 'vitest'

import { ReducedMotionProvider } from '@/app/reduced-motion'
import { StoryPlayer } from '@/stories/engine/story-player'
import { duration } from '@/styles/motion'

let now = 0
let queue: FrameRequestCallback[] = []
let reduced = false

/** Run `ms` of rAF frames (the player's only clock). */
export function frames(ms: number, hz = 60) {
  const step = 1000 / hz
  const end = now + ms
  while (now < end) {
    now += step
    const run = queue
    queue = []
    act(() => run.forEach((cb) => cb(now)))
  }
}

export async function settle() {
  await act(async () => {
    for (let i = 0; i < 4; i++) await Promise.resolve()
  })
}

export function setupFrames(opts: { reducedMotion?: boolean } = {}) {
  now = 0
  queue = []
  reduced = opts.reducedMotion ?? false
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    queue.push(cb)
    return queue.length
  })
  vi.stubGlobal('cancelAnimationFrame', () => {})
  vi.stubGlobal(
    'matchMedia',
    (query: string) =>
      ({
        matches: reduced && query.includes('reduce'),
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  )
  window.history.replaceState(null, '')
}

export function services(over: Partial<StoryServices['features']> = {}): StoryServices {
  return {
    features: {
      cards: false,
      twins: false,
      groups: false,
      questions: false,
      github: false,
      ...over,
    },
    backendStatus: over.questions ? 'online' : 'offline',
    twin: { status: 'not-joined' },
    joinTwin: () => Promise.resolve({ status: 'not-joined' }),
    declineTwin: () => {},
    refreshTwin: () => Promise.resolve({ status: 'not-joined' }),
  }
}

/** Mount the player on `stories` and play past the QUESTION act card onto the first one. */
export async function mountAct3(
  stories: readonly StoryDefinition[],
  vm: ViewModel,
  svc: StoryServices = services(),
) {
  const onEnd = vi.fn()
  const utils = render(
    <ReducedMotionProvider>
      <StoryPlayer stories={stories} vm={vm} services={svc} onClose={vi.fn()} onEnd={onEnd} />
    </ReducedMotionProvider>,
  )
  const root = () => utils.container.ownerDocument.querySelector('[data-story-player]')!
  frames(duration.actCardLong + 100)
  await settle()
  return { ...utils, onEnd, root, item: () => root().getAttribute('data-item') }
}
