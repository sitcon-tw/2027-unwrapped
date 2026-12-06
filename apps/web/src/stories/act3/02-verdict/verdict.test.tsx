import { act3Copy } from '@unwrapped/content/copy/act3'
import type { ViewModel } from '@unwrapped/model'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { initialState, store } from '@/data/store'
import { fixtureViewModel } from '@/routes/story/lab/fixtures'
import { interactiveLengths } from '@/stories/engine/timeline'

import { frames, mountAct3, settle, setupFrames } from '../common/player.test-helper'
import { verdictStory } from './index'
import { quote, T32, T32_TIMING, VERDICT_MAX, verdictAnnounce, verdictsValue } from './model'

/** The story's own phase lengths, not the engine defaults. */
const lengths = interactiveLengths({ kind: 'interactive', ...verdictStory.interactive })

beforeEach(() => {
  setupFrames()
  store.setState(initialState())
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  store.setState(initialState())
})

const full = fixtureViewModel('full')

function withVerdicts(verdicts: string[], agentName: string | null = 'Claude Code'): ViewModel {
  return {
    ...full,
    'agent-verdict': {
      ok: true,
      value: { mode: 'agent', verdicts, answers: { count: 4213, source: 'agent' }, agentName },
    },
  }
}

async function mountVerdict(vm: ViewModel = full) {
  const p = await mountAct3([verdictStory], vm)
  expect(p.item()).toBe('agent-verdict')
  frames(lengths.introMs)
  await settle()
  return p
}

describe('3.2 agent verdict', () => {
  it.each([
    ['full', true],
    ['no-agent', false],
    ['no-github', true],
    ['github-only', false],
    ['sparse', false],
  ] as const)('available under %s: %s', (role, expected) => {
    expect(verdictStory.available(fixtureViewModel(role))).toBe(expected)
  })

  it('plays the storyboard lead-in in its own intro', () => {
    expect(verdictStory.interactive).toEqual(T32_TIMING)
    expect([T32.answers, T32.listen, T32.from, T32.verdicts, T32.hint]).toEqual([
      120, 2400, 3000, 3200, 4400,
    ])
    expect(T32.hint).toBeLessThan(lengths.introMs)
    // The answers line is on screen for at least 2s before the listen line replaces it.
    expect(T32.listen - T32.answers).toBeGreaterThanOrEqual(2000)
  })

  it('skips when every verdict is empty after cleaning; keeps what is left', () => {
    expect(verdictStory.available(withVerdicts(['  ', '‮']))).toBe(false)
    expect(verdictsValue(withVerdicts(['', 'ok']))!.items).toEqual([{ index: 1, text: 'ok' }])
  })

  it('cleans and caps untrusted verdicts', () => {
    const v = verdictsValue(withVerdicts(['a‮b\nc', 'x'.repeat(100)]))!
    expect(v.items[0]!.text).toBe('a b c')
    expect([...v.items[1]!.text]).toHaveLength(VERDICT_MAX)
    expect(quote('x'.repeat(VERDICT_MAX)).length).toBeLessThanOrEqual(act3Copy.verdictQuote.max)
  })

  it('renders hostile verdicts as text, never as HTML', async () => {
    const evil = '<img src=x onerror="alert(1)">'
    await mountVerdict(withVerdicts([evil, '<b>bold</b>']))
    const page = document.querySelector('[data-page="agent-verdict"]')!
    expect(page.querySelector('img, b')).toBeNull()
    expect(screen.getByRole('radio', { name: quote(evil) })).toBeTruthy()
  })

  it('waits for a pick; the pick goes to selections and the reveal plays', async () => {
    const p = await mountVerdict()
    const radios = screen.getAllByRole('radio')
    expect(radios).toHaveLength(3)
    expect(screen.getByRole('radiogroup').getAttribute('aria-label')).toBe(
      act3Copy.verdictPick.text,
    )
    frames(20_000)
    await settle()
    expect(p.item()).toBe('agent-verdict')
    expect(store.getState().selections.verdictIndex).toBeNull()

    fireEvent.click(radios[1]!)
    await settle()
    expect(p.item()).toBe('agent-verdict')
    expect(radios[1]!.getAttribute('aria-checked')).toBe('true')
    expect(radios[0]).toHaveProperty('disabled', true)
    expect(store.getState().selections.verdictIndex).toBe(1)
    // A second tap changes nothing.
    fireEvent.click(radios[1]!)
    fireEvent.click(radios[2]!)
    expect(store.getState().selections.verdictIndex).toBe(1)
    frames(lengths.revealMs + 200)
    await settle()
    expect(p.onEnd).toHaveBeenCalledOnce()
  })

  it('moves focus with the arrow keys without picking', async () => {
    await mountVerdict()
    const radios = screen.getAllByRole('radio')
    expect(radios.map((r) => r.tabIndex)).toEqual([0, -1, -1])
    radios[0]!.focus()
    fireEvent.keyDown(radios[0]!, { key: 'ArrowRight' })
    await settle()
    expect(document.activeElement).toBe(radios[1])
    expect(radios.map((r) => r.tabIndex)).toEqual([-1, 0, -1])
    fireEvent.keyDown(radios[1]!, { key: 'ArrowLeft' })
    fireEvent.keyDown(radios[0]!, { key: 'ArrowLeft' })
    await settle()
    expect(document.activeElement).toBe(radios[2])
    expect(store.getState().selections.verdictIndex).toBeNull()
  })

  it('announces the source then each verdict; shares the pick', () => {
    const text = verdictAnnounce(full)
    expect(text).toContain(act3Copy.verdictFrom.text.replace('{agent}', 'Claude Code'))
    for (const v of verdictsValue(full)!.items) expect(text).toContain(quote(v.text))
    store.setState({ selections: { ...store.getState().selections, verdictIndex: 2 } })
    const frame = verdictStory.shareFrame!(full)
    expect(frame.data.hero).toBe(quote(verdictsValue(full)!.items[2]!.text))
    expect(frame.data.kicker).toBe(act3Copy.verdictFrom.text.replace('{agent}', 'Claude Code'))
  })
})
