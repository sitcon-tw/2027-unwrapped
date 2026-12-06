import { act1Copy } from '@unwrapped/content/copy/act1'
import type { StoryServices } from '@unwrapped/model'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ReducedMotionProvider } from '@/app/reduced-motion'
import { GUESS_REVEAL } from '@/motion'
import { fixtureViewModel } from '@/routes/story/lab/fixtures'
import { StoryPlayer } from '@/stories/engine/story-player'
import { interactiveLengths } from '@/stories/engine/timeline'

import { commandPlaylistStory } from './index'
import { barScale, commandKey, playlistValue, rowAt, T17, T17_SPEC, typoText } from './model'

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

const services: StoryServices = {
  features: { cards: false, twins: false, groups: false, questions: false, github: false },
  backendStatus: 'offline',
  twin: { status: 'not-joined' },
  joinTwin: () => Promise.resolve({ status: 'not-joined' }),
  declineTwin: () => {},
  refreshTwin: () => Promise.resolve({ status: 'not-joined' }),
}

const vm = fixtureViewModel('full')
/** The story's own phase lengths, not the engine defaults. */
const lengths = interactiveLengths({ kind: 'interactive', ...commandPlaylistStory.interactive })

/** Mount the player on 1.7 alone and play past the EXPLORE card. */
async function mountPlaylist() {
  const onEnd = vi.fn()
  const utils = render(
    <ReducedMotionProvider>
      <StoryPlayer
        stories={[commandPlaylistStory]}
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
  expect(root().getAttribute('data-item')).toBe('command-playlist')
  frames(lengths.introMs)
  await settle()
  return { onEnd, root }
}

const option = (name: string) => screen.getByRole('radio', { name })
const readOut = () =>
  document.querySelector('[data-page="command-playlist"] [aria-live="polite"]')?.textContent ?? ''

describe('1.7 command playlist', () => {
  it('shows the playlist for 6s after the guess beats and quiz exit (storyboard 1.7)', () => {
    expect(lengths.revealMs - GUESS_REVEAL.revealAt).toBe(6000)
    expect(T17_SPEC).toEqual({ kind: 'interactive', ...commandPlaylistStory.interactive })
  })

  it.each([
    ['full', true],
    ['no-agent', true],
    ['no-github', true],
    ['github-only', false],
    ['sparse', false],
  ] as const)('available under %s: %s', (role, expected) => {
    expect(commandPlaylistStory.available(fixtureViewModel(role))).toBe(expected)
  })

  it('offers #1 plus three others from the top 10', () => {
    const p = playlistValue(vm)!
    const keys = p.guessOptions.map(commandKey)
    expect(keys).toHaveLength(4)
    expect(keys).toContain(commandKey(p.top[0]!))
    const top10 = p.top.map(commandKey)
    for (const k of keys) expect(top10).toContain(k)
  })

  it('brings #1 in last and scales bars to it', () => {
    const p = playlistValue(vm)!
    expect(rowAt(0, 10)).toBeGreaterThan(rowAt(9, 10))
    expect(rowAt(9, 10)).toBe(T17.rows)
    expect(barScale(p.top[0]!, p.top[0]!)).toBe(1)
    expect(barScale(p.top[1]!, p.top[0]!)).toBeCloseTo(6011 / 9120)
    expect(typoText(p)).toBe(
      act1Copy.cmdTypo.text.replace('{typo}', 'gti').replace('{count}', '31'),
    )
  })

  it('unanswered: waits without advancing; the bar breathes after 8s', async () => {
    const { onEnd, root } = await mountPlaylist()
    expect(screen.getAllByRole('radio')).toHaveLength(4)
    expect(root().hasAttribute('data-waiting')).toBe(true)
    expect(root().hasAttribute('data-breathing')).toBe(false)
    frames(6000)
    await settle()
    expect(root().hasAttribute('data-breathing')).toBe(true)
    frames(20_000)
    await settle()
    expect(root().getAttribute('data-item')).toBe('command-playlist')
    expect(onEnd).not.toHaveBeenCalled()
    expect(
      screen.getAllByRole('radio').every((r) => r.getAttribute('aria-checked') === 'false'),
    ).toBe(true)
    expect(readOut()).toBe('')
  })

  it('right guess: locks in the pick first, then marks it correct, then plays the playlist', async () => {
    const { onEnd, root } = await mountPlaylist()
    fireEvent.click(option('git'))
    await settle()
    // Tapping an option never navigates.
    expect(root().getAttribute('data-item')).toBe('command-playlist')
    expect(option('git').getAttribute('aria-checked')).toBe('true')
    // Beat 1: your pick locks in alone with lavender before the answer is marked.
    expect(option('git').getAttribute('data-state')).toBe('picked')
    expect(option('git').className).toContain('border-lavender')
    for (const name of ['cd', 'nvim', 'vim']) {
      expect(option(name)).toHaveProperty('disabled', true)
      expect(option(name).getAttribute('data-state')).toBe('idle')
    }
    // Beat 2: answer is marked in celestial, quiz is still on screen (not revealed yet).
    frames(GUESS_REVEAL.answerAt + 100)
    await settle()
    expect(option('git').getAttribute('data-state')).toBe('correct')
    expect(option('git').className).toContain('border-celestial')
    expect(readOut()).toBe('')
    // Beat 3: after quiz exit, the playlist enters and announces the top three.
    frames(GUESS_REVEAL.revealAt - GUESS_REVEAL.answerAt + 100)
    await settle()
    expect(readOut()).toContain('git')
    expect(readOut()).toContain('9,120')
    // Only the first three are read.
    expect(readOut()).not.toContain('pnpm')
    frames(lengths.revealMs - GUESS_REVEAL.revealAt - 200 - 100)
    await settle()
    // The playlist stays its full 6s: not over yet.
    expect(onEnd).not.toHaveBeenCalled()
    frames(300)
    await settle()
    expect(onEnd).toHaveBeenCalledOnce()
  })

  it('wrong guess: locks in the pick first, then keeps it marked alongside the answer', async () => {
    const { onEnd } = await mountPlaylist()
    fireEvent.click(option('cd'))
    await settle()
    expect(option('cd').getAttribute('aria-checked')).toBe('true')
    expect(option('git').getAttribute('aria-checked')).toBe('false')
    // Beat 1: only your pick is highlighted.
    expect(option('cd').getAttribute('data-state')).toBe('picked')
    expect(option('cd').className).toContain('border-lavender')
    expect(option('git').getAttribute('data-state')).toBe('idle')
    // A second tap changes nothing.
    fireEvent.click(option('git'))
    await settle()
    expect(option('git').getAttribute('aria-checked')).toBe('false')
    // Beat 2: your pick stays marked as wrong (lavender), the real answer lights up (celestial).
    frames(GUESS_REVEAL.answerAt + 100)
    await settle()
    expect(option('cd').getAttribute('data-state')).toBe('wrong')
    expect(option('cd').className).toContain('border-lavender')
    expect(option('git').getAttribute('data-state')).toBe('answer')
    expect(option('git').className).toContain('border-celestial')
    frames(lengths.revealMs - GUESS_REVEAL.answerAt + 100)
    await settle()
    expect(onEnd).toHaveBeenCalledOnce()
  })

  it('announces the question first; the share frame never includes the guess', () => {
    expect(commandPlaylistStory.announce(vm)).toBe(act1Copy.cmdGuessQuestion.text)
    const frame = commandPlaylistStory.shareFrame!(vm)
    expect(frame.data.kicker).toBe(act1Copy.cmdPlaylistLabel.text)
    expect(frame.data.hero).toBe('git')
    expect(JSON.stringify(frame.data)).not.toContain(act1Copy.cmdGuessQuestion.text)
  })
})
