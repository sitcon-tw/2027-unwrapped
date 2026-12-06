import { act3Copy } from '@unwrapped/content/copy/act3'
import { act, cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CARD_MORPH_NAME } from '@/routes/cards/morph'
import { fixtureViewModel } from '@/routes/story/lab/fixtures'

import { frames, mountAct3, settle, setupFrames } from '../common/player.test-helper'
import { creditsStory } from './index'
import {
  CREDITS_CLOSINGS,
  CREDITS_MS,
  EGG,
  EGG_TAPS,
  isEggFound,
  pickCreditsClosing,
  resetEggForTests,
  T34,
} from './model'
import { universeCanvas } from './morph'

beforeEach(() => {
  setupFrames()
  resetEggForTests()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  document.querySelectorAll('canvas').forEach((c) => c.remove())
  Reflect.deleteProperty(document, 'startViewTransition')
})

const full = fixtureViewModel('full')
const clue = () => screen.getByRole('button', { name: act3Copy.creditsClue.text })
const page = () => document.querySelector('[data-page="credits"]')!
const lit = () => page().querySelectorAll('[data-lit]').length

async function mountCredits() {
  const p = await mountAct3([creditsStory], full)
  expect(p.item()).toBe('credits')
  frames(T34.clue + 600)
  await settle()
  return p
}

describe('3.4 credits', () => {
  it.each([
    ['full', true],
    ['no-agent', true],
    ['no-github', true],
    ['github-only', true],
    ['sparse', true],
  ] as const)('available under %s: %s', (role, expected) => {
    expect(creditsStory.available(fixtureViewModel(role))).toBe(expected)
  })

  it('ends after CREDITS_MS and hands over to the cards page (onEnd)', async () => {
    const p = await mountCredits()
    expect(creditsStory.announce(full)).toBe(act3Copy.creditsInvite.text)
    frames(CREDITS_MS)
    await settle()
    expect(p.onEnd).toHaveBeenCalledOnce()
  })

  it('picks randomly across all three closing quotes and renders both steps', async () => {
    expect(pickCreditsClosing(() => 0)).toEqual(CREDITS_CLOSINGS[0])
    expect(pickCreditsClosing(() => 0.5)).toEqual(CREDITS_CLOSINGS[1])
    expect(pickCreditsClosing(() => 0.99)).toEqual(CREDITS_CLOSINGS[2])

    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    await mountCredits()
    const closingEl = page().querySelector('[data-credits-step="closing"]')!
    expect(closingEl.textContent).toContain(CREDITS_CLOSINGS[1]!.lead)
    expect(closingEl.textContent).toContain(CREDITS_CLOSINGS[1]!.body)
    const inviteEl = page().querySelector('[data-credits-step="invite"]')!
    expect(inviteEl.textContent).toContain(act3Copy.creditsInvite.text)
  })

  it('lights a spot per tap without a count; 12 taps are not enough', async () => {
    await mountCredits()
    for (let i = 0; i < EGG_TAPS - 1; i++) fireEvent.click(clue())
    await settle()
    expect(lit()).toBe(12)
    expect(page().querySelector('[data-egg]')).toBeNull()
    expect(page().textContent).not.toMatch(/\b1[0-3]\b/)
  })

  it('13 taps: 6 × 7 = 42, 6 + 7 = 13, 3 月 13 日; holds the credits until 3s after', async () => {
    const p = await mountCredits()
    for (let i = 0; i < EGG_TAPS; i++) fireEvent.click(clue())
    await settle()
    const egg = () => page().querySelector('[data-egg]')?.getAttribute('data-egg')
    const live = () => page().querySelector('[data-egg-live]')!.textContent
    expect(egg()).toBe('multiply')
    expect(live()).toContain(act3Copy.eggMultiply.text)
    expect(live()).toContain(act3Copy.eggMultiplyNote.text)
    expect(p.root().hasAttribute('data-paused')).toBe(true)
    expect(isEggFound()).toBe(true)
    // Held: the story does not end however long the frames run.
    frames(CREDITS_MS * 2)
    await settle()
    expect(p.onEnd).not.toHaveBeenCalled()

    act(() => {
      vi.advanceTimersByTime(EGG.add)
    })
    await settle()
    expect(live()).toBe(act3Copy.eggAdd.text)
    act(() => {
      vi.advanceTimersByTime(EGG.date - EGG.add)
    })
    await settle()
    expect(live()).toBe(act3Copy.eggDate.text)
    // A 14th tap changes nothing.
    fireEvent.click(clue())
    act(() => {
      vi.advanceTimersByTime(EGG.after - 10)
    })
    await settle()
    expect(p.root().hasAttribute('data-paused')).toBe(true)
    act(() => {
      vi.advanceTimersByTime(20)
    })
    await settle()
    expect(p.root().hasAttribute('data-paused')).toBe(false)
    expect(egg()).toBe('date')
    frames(CREDITS_MS)
    await settle()
    expect(p.onEnd).toHaveBeenCalledOnce()
  })

  it('shares the credits invite line while the egg is not found', () => {
    expect(isEggFound()).toBe(false)
    expect(creditsStory.shareFrame!(full).data.hero).toBe(act3Copy.creditsInvite.text)
  })

  it('shares the egg after it was found', async () => {
    await mountCredits()
    for (let i = 0; i < EGG_TAPS; i++) fireEvent.click(clue())
    const frame = creditsStory.shareFrame!(full)
    expect(frame.data.hero).toBe(act3Copy.eggDate.text)
    expect(frame.data.support).toEqual([
      act3Copy.eggMultiply.text,
      act3Copy.eggMultiplyNote.text,
      act3Copy.eggAdd.text,
    ])
  })

  it('names the universe canvas as the morph source while on screen (View Transitions)', async () => {
    Object.assign(document, { startViewTransition: () => {} })
    const canvas = document.createElement('canvas')
    canvas.setAttribute('data-universe', '')
    document.body.prepend(canvas)
    expect(universeCanvas()).toBe(canvas)
    const p = await mountCredits()
    expect(canvas.style.getPropertyValue('view-transition-name')).toBe(CARD_MORPH_NAME)
    p.unmount()
    expect(canvas.style.getPropertyValue('view-transition-name')).toBe('')
  })

  it('without View Transitions leaves the canvas alone (crossfade instead)', async () => {
    const canvas = document.createElement('canvas')
    canvas.setAttribute('data-universe', '')
    document.body.prepend(canvas)
    await mountCredits()
    expect(canvas.style.getPropertyValue('view-transition-name')).toBe('')
  })

  it('prefers the story page canvas over the host while both exist', () => {
    const host = document.createElement('canvas')
    host.setAttribute('data-universe', '')
    const main = document.createElement('main')
    main.setAttribute('data-route', 'story')
    const own = document.createElement('canvas')
    own.setAttribute('data-universe', '')
    main.append(own)
    document.body.append(host, main)
    expect(universeCanvas()).toBe(own)
    main.remove()
    expect(universeCanvas()).toBe(host)
  })
})
