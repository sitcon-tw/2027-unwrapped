import type { StoryProps, StoryServices, ViewModel } from '@unwrapped/model'
import { render } from '@testing-library/react'
import { motionValue } from 'motion/react'
import type { ComponentType } from 'react'
import { vi } from 'vitest'

import { StoryTimelineProvider } from '@/motion'

/** Services with twins on and every action mocked (tests only); the mocks are returned alongside. */
export function mockServices(over: Partial<StoryServices> = {}) {
  const joinTwin = vi.fn(() => Promise.resolve({ status: 'waiting', id: 't1' } as const))
  const declineTwin = vi.fn()
  const refreshTwin = vi.fn(() => Promise.resolve({ status: 'waiting', id: 't1' } as const))
  const services: StoryServices = {
    features: { cards: true, twins: true, groups: true, questions: true, github: true },
    backendStatus: 'online',
    twin: { status: 'not-joined' },
    joinTwin,
    declineTwin,
    refreshTwin,
    ...over,
  }
  return { services, joinTwin, declineTwin, refreshTwin }
}

/** Render a story component still at `at` progress, without the player or a universe. */
export function renderStory(
  Component: ComponentType<StoryProps>,
  vm: ViewModel,
  opts: {
    at?: number
    active?: boolean
    services?: StoryServices
    interactive?: boolean
    onInteractiveDone?: () => void
  } = {},
) {
  const progress = motionValue(opts.at ?? 1)
  const spec = opts.interactive
    ? ({ kind: 'interactive' } as const)
    : ({ kind: 'timed', durationMs: 10000 } as const)
  const props: StoryProps = {
    vm,
    progress,
    paused: false,
    active: opts.active ?? true,
    direction: 1,
    reducedMotion: false,
    onInteractiveDone: opts.onInteractiveDone ?? vi.fn(),
    services: opts.services ?? mockServices().services,
  }
  const ui = (p: StoryProps) => (
    <StoryTimelineProvider progress={progress} spec={spec} direction={1} reducedMotion={false}>
      <Component {...p} />
    </StoryTimelineProvider>
  )
  const utils = render(ui(props))
  return {
    ...utils,
    progress,
    props,
    rerenderWith: (over: Partial<StoryProps>) => utils.rerender(ui({ ...props, ...over })),
  }
}
