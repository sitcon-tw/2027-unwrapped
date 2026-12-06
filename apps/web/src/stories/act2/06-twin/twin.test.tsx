import { act2Copy } from '@unwrapped/content/copy/act2'
import { optinCopy } from '@unwrapped/content/copy/optin'
import type { TwinState } from '@unwrapped/model'
import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { fixtureViewModel } from '@/routes/story/lab/fixtures'

import { mockServices, renderStory } from '../test-utils'
import { initialState, store } from '@/data/store'

import { universeTwinStory } from './index'
import { canJoin, cityName, T26, twinValue, twinView, WAITING_END } from './model'
import { UniverseTwin } from './twin'

afterEach(() => {
  cleanup()
  store.setState(initialState())
})

const vm = fixtureViewModel('full')

function joinButton() {
  return screen.getByText(optinCopy.twinJoin.text).closest('button')!
}
const isDisabled = (b: HTMLButtonElement) =>
  b.disabled || b.getAttribute('aria-disabled') === 'true' || b.hasAttribute('data-disabled')

function tickAdult(container: HTMLElement) {
  fireEvent.click(container.querySelector('[data-twin-adult]')!)
}
function pickCity(container: HTMLElement, code: string) {
  fireEvent.change(container.querySelector('[data-twin-city]')!, { target: { value: code } })
}

describe('2.6 universe twin: 18+ gate', () => {
  it('needs both the 18+ tick and a city', () => {
    expect(canJoin(false, 'TPE')).toBe(false)
    expect(canJoin(true, '')).toBe(false)
    expect(canJoin(true, 'XXX')).toBe(false)
    expect(canJoin(true, 'TXG')).toBe(true)
  })

  it('keeps "join" disabled until 18+ is ticked and a city is chosen', () => {
    const mock = mockServices()
    const { services } = mock
    const { container } = renderStory(UniverseTwin, vm, { at: 0.5, interactive: true, services })
    expect(isDisabled(joinButton())).toBe(true)
    pickCity(container, 'TXG')
    expect(isDisabled(joinButton())).toBe(true)
    fireEvent.click(joinButton())
    expect(mock.joinTwin).not.toHaveBeenCalled()
    tickAdult(container)
    expect(isDisabled(joinButton())).toBe(false)
  })

  it('joins with the accent button: Signal Pink stays for SITCON calls to action (V1-10)', () => {
    renderStory(UniverseTwin, vm, { at: 0.5, interactive: true })
    expect(joinButton().className).toContain('bg-orbit')
    expect(joinButton().className).not.toContain('bg-signal')
  })

  it('lists the 22 cities plus overseas, and states what is uploaded and for how long', () => {
    const { container } = renderStory(UniverseTwin, vm, { at: 0.5, interactive: true })
    const options = container.querySelectorAll('[data-twin-city] option:not([disabled])')
    expect(options).toHaveLength(23)
    const text = container.textContent ?? ''
    expect(text).toContain(optinCopy.twinFields.text)
    expect(text).toContain(optinCopy.twinNoContact.text)
    expect(text).toContain(optinCopy.keepUntilEvent.text)
  })
})

describe('2.6 universe twin: API (mocked services)', () => {
  it('uploads vector, 18+, city and the gift command from the VM, then moves on', async () => {
    const onInteractiveDone = vi.fn()
    const mock = mockServices()
    const { services } = mock
    const { container } = renderStory(UniverseTwin, vm, {
      at: 0.5,
      interactive: true,
      services,
      onInteractiveDone,
    })
    tickAdult(container)
    pickCity(container, 'KHH')
    await act(async () => {
      fireEvent.click(joinButton())
      await Promise.resolve()
    })
    const t = twinValue(vm)!
    expect(mock.joinTwin).toHaveBeenCalledWith({
      vector: t.vector,
      ageConfirmed: true,
      city: 'KHH',
      giftCommand: 1,
    })
    expect(t.vector).toHaveLength(32)
    expect(onInteractiveDone).toHaveBeenCalledTimes(1)
  })

  it('"not now" declines for the session and moves on without uploading', () => {
    const onInteractiveDone = vi.fn()
    const mock = mockServices()
    const { services } = mock
    renderStory(UniverseTwin, vm, { at: 0.5, interactive: true, services, onInteractiveDone })
    fireEvent.click(screen.getByText(optinCopy.decline.text))
    expect(mock.declineTwin).toHaveBeenCalledTimes(1)
    expect(mock.joinTwin).not.toHaveBeenCalled()
    expect(onInteractiveDone).toHaveBeenCalledTimes(1)
  })

  it('"not now" skips the reveal: advanceNow, once (V1-5)', () => {
    const onInteractiveDone = vi.fn()
    const advanceNow = vi.fn()
    const mock = mockServices()
    const { rerenderWith } = renderStory(UniverseTwin, vm, {
      at: 0.5,
      interactive: true,
      services: mock.services,
      onInteractiveDone,
    })
    rerenderWith({ advanceNow })
    fireEvent.click(screen.getByText(optinCopy.decline.text))
    fireEvent.click(screen.getByText(optinCopy.decline.text))
    expect(mock.declineTwin).toHaveBeenCalledTimes(1)
    expect(advanceNow).toHaveBeenCalledTimes(1)
    expect(onInteractiveDone).not.toHaveBeenCalled()
  })

  it('B (waiting) ends itself 5s into the 7s reveal, on the clock', () => {
    expect(universeTwinStory.interactive).toEqual({ revealMs: T26.matchedMs })
    expect([T26.waitingMs, T26.matchedMs]).toEqual([5000, 7000])
    const advanceNow = vi.fn()
    const mock = mockServices({ twin: { status: 'waiting', id: 't1' } })
    const { rerenderWith, progress } = renderStory(UniverseTwin, vm, {
      at: 0.5,
      interactive: true,
      services: mock.services,
    })
    rerenderWith({ advanceNow })
    act(() => progress.set(WAITING_END - 0.01))
    expect(advanceNow).not.toHaveBeenCalled()
    act(() => progress.set(WAITING_END))
    act(() => progress.set(WAITING_END + 0.01))
    expect(advanceNow).toHaveBeenCalledOnce()
  })

  it('C (matched) never ends early', () => {
    const advanceNow = vi.fn()
    const twin: TwinState = {
      status: 'matched',
      id: 't1',
      match: { city: 'TXG', giftCommand: 1, similarity: 912 },
    }
    const { rerenderWith, progress } = renderStory(UniverseTwin, vm, {
      at: 0.5,
      interactive: true,
      services: mockServices({ twin }).services,
    })
    rerenderWith({ advanceNow })
    act(() => progress.set(0.99))
    expect(advanceNow).not.toHaveBeenCalled()
  })

  it('shows the waiting state after joining', () => {
    const mock = mockServices({ twin: { status: 'waiting', id: 't1' } })
    const { services } = mock
    const { container } = renderStory(UniverseTwin, vm, { at: 1, interactive: true, services })
    expect(container.querySelector('[data-twin-view]')?.getAttribute('data-twin-view')).toBe(
      'waiting',
    )
    expect(container.textContent).toContain(optinCopy.twinWaiting.text)
    expect(container.querySelector('[data-twin-invite]')).toBeNull()
  })

  it('reveals the city and the gifted command when matched', () => {
    const twin: TwinState = {
      status: 'matched',
      id: 't1',
      match: { city: 'TXG', giftCommand: 1, similarity: 912 },
    }
    const mock = mockServices({ twin })
    const { services } = mock
    const { container } = renderStory(UniverseTwin, vm, { at: 1, interactive: true, services })
    const text = container.textContent ?? ''
    expect(text).toContain(act2Copy.twinFrom.text.replace('{city}', cityName('TXG')!))
    expect(text).toContain(act2Copy.twinGift.text)
    const gift = container.querySelector('code')!
    expect(gift.textContent).toBe('git')
    // Noto Sans like everywhere else (PLAN), not the UA's monospace for <code>.
    expect(gift.classList).toContain('font-sans')
    expect(text).not.toContain('TXG')
  })

  it('re-checks a waiting twin once, only while active, and plays through', () => {
    const onInteractiveDone = vi.fn()
    const mock = mockServices({ twin: { status: 'waiting', id: 't1' } })
    const { services } = mock
    const { rerenderWith, progress } = renderStory(UniverseTwin, vm, {
      at: 0,
      active: false,
      interactive: true,
      services,
      onInteractiveDone,
    })
    // Pre-mounted (inactive): no network, no advancing.
    expect(mock.refreshTwin).not.toHaveBeenCalled()
    expect(onInteractiveDone).not.toHaveBeenCalled()
    rerenderWith({ active: true })
    expect(mock.refreshTwin).toHaveBeenCalledTimes(1)
    // Answered on the first tick of the clock, after the player has loaded the story.
    expect(onInteractiveDone).not.toHaveBeenCalled()
    act(() => progress.set(0.01))
    expect(onInteractiveDone).toHaveBeenCalledTimes(1)
    act(() => progress.set(0.2))
    expect(onInteractiveDone).toHaveBeenCalledTimes(1)
  })

  it('maps service states to the storyboard states', () => {
    expect(twinView({ status: 'not-joined' })).toBe('invite')
    expect(twinView({ status: 'joining' })).toBe('invite')
    expect(twinView({ status: 'error', problem: 'x' })).toBe('invite')
    expect(twinView({ status: 'waiting', id: 'a' })).toBe('waiting')
    expect(twinView({ status: 'declined' })).toBe('none')
  })

  it('is left out without a command to gift (no shell module)', () => {
    expect(twinValue(fixtureViewModel('sparse'))).toBeNull()
  })
})

describe('2.6 universe twin: share only once matched', () => {
  const matched: TwinState = {
    status: 'matched',
    id: 't1',
    match: { city: 'TXG', giftCommand: 1, similarity: 912 },
  }

  it('is not shareable when the visit starts in A or B; is when matched', () => {
    expect(universeTwinStory.shareable!(vm)).toBe(false)
    store.setState({ twin: { ...store.getState().twin, state: { status: 'waiting', id: 't1' } } })
    expect(universeTwinStory.shareable!(vm)).toBe(false)
    store.setState({ twin: { ...store.getState().twin, state: matched } })
    expect(universeTwinStory.shareable!(vm)).toBe(true)
    const frame = universeTwinStory.shareFrame!(vm)
    expect(frame.data.hero).toBe(act2Copy.twinFrom.text.replace('{city}', cityName('TXG')!))
    expect(JSON.stringify(frame.data)).toContain('git')
  })

  it('offers the frame live: none while inviting or waiting, the match once matched', () => {
    const setShareFrame = vi.fn()
    const mock = mockServices()
    const { rerenderWith, props } = renderStory(UniverseTwin, vm, {
      at: 0.5,
      interactive: true,
      services: mock.services,
    })
    rerenderWith({ setShareFrame })
    expect(setShareFrame).toHaveBeenLastCalledWith(null)
    rerenderWith({
      setShareFrame,
      services: { ...props.services, twin: { status: 'waiting', id: 't1' } },
    })
    expect(setShareFrame).toHaveBeenLastCalledWith(null)
    rerenderWith({ setShareFrame, services: { ...props.services, twin: matched } })
    const frame = setShareFrame.mock.lastCall![0] as { data: { hero: string } }
    expect(frame.data.hero).toBe(act2Copy.twinFrom.text.replace('{city}', cityName('TXG')!))
  })

  it('offers nothing while pre-mounted (inactive)', () => {
    const setShareFrame = vi.fn()
    const { rerenderWith } = renderStory(UniverseTwin, vm, {
      at: 0,
      active: false,
      interactive: true,
    })
    rerenderWith({ setShareFrame, active: false })
    expect(setShareFrame).not.toHaveBeenCalled()
  })
})
