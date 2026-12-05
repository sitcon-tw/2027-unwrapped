import type { StoryDefinition, StoryProps, StoryServices } from '@unwrapped/model'
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ReducedMotionProvider } from '@/app/reduced-motion'
import { initialState, store, updateSlice } from '@/data/store'
import { StoryPlayer } from '@/stories/engine/story-player'

import { FIXTURES } from './lab/fixtures'
import { useStoryViewModel } from './route'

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
  store.setState(initialState())
  updateSlice('payload', { payload: FIXTURES.full.payload })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  store.setState(initialState())
})

const services: StoryServices = {
  features: { cards: false, twins: false, groups: false, questions: false, github: false },
  backendStatus: 'offline',
  twin: { status: 'not-joined' },
  joinTwin: () => Promise.resolve({ status: 'not-joined' }),
  declineTwin: () => {},
  refreshTwin: () => Promise.resolve({ status: 'not-joined' }),
}

const seen: unknown[] = []

function timed(id: 'three-whys' | 'credits'): StoryDefinition {
  return {
    id,
    act: 3,
    duration: 6000,
    available: () => true,
    scene: () => {
      throw new Error('no universe')
    },
    prepare: () => Promise.resolve(),
    Component: ({ vm }: StoryProps) => {
      seen.push(vm)
      return <p>{id}</p>
    },
    announce: () => id,
  }
}

function Harness({ onEnd }: { onEnd: () => void }) {
  const vm = useStoryViewModel()
  if (!vm) return null
  return (
    <StoryPlayer
      stories={[timed('three-whys'), timed('credits')]}
      vm={vm}
      services={services}
      onClose={() => {}}
      onEnd={onEnd}
    />
  )
}

describe('story ViewModel and selections', () => {
  it('writing selections mid-story keeps the VM, the index and the clock', async () => {
    const onEnd = vi.fn()
    const { container } = render(
      <ReducedMotionProvider>
        <Harness onEnd={onEnd} />
      </ReducedMotionProvider>,
    )
    const item = () => container.querySelector('[data-story-player]')?.getAttribute('data-item')
    frames(3300) // QUESTION card (3.2s)
    await settle()
    expect(item()).toBe('three-whys')
    frames(4000)
    const vmBefore = seen.at(-1)
    act(() => {
      updateSlice('selections', { verdictIndex: 2, question: 'why?', questionToWall: true })
    })
    await settle()
    expect(seen.at(-1)).toBe(vmBefore)
    // 4s were played; 2s more ends three-whys. A reload would need the full 6s again.
    frames(2100)
    await settle()
    expect(item()).toBe('credits')
  })

  it('decides the CTA from the visit time, not the epoch', () => {
    function Probe() {
      const vm = useStoryViewModel()
      const s = vm?.['bring-your-question']
      return <p data-cta>{s?.ok ? s.value.cta : ''}</p>
    }
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-02-01T00:00:00+08:00'))
    const { container } = render(<Probe />)
    vi.useRealTimers()
    expect(container.querySelector('[data-cta]')?.textContent).toBe('tickets')
  })
})
