import { act3Copy } from '@unwrapped/content/copy/act3'
import { memoryCopy } from '@unwrapped/content/copy/memory'
import type { ViewModel } from '@unwrapped/model'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { initialState, store } from '@/data/store'
import { fixtureViewModel } from '@/routes/story/lab/fixtures'
import { interactiveLengths } from '@/stories/engine/timeline'

import { frames, mountAct3, settle, setupFrames } from '../../act3/common/player.test-helper'
import { memoryVerdictStory, verdictStory } from './index'
import {
  answersText,
  quote,
  T32,
  T32_TIMING,
  VERDICT_MAX,
  verdictAnnounce,
  verdictsValue,
} from './model'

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

describe('2.8 agent verdict', () => {
  it('closes act 2 in its sky, without the black hole', () => {
    expect(verdictStory.act).toBe(2)
    expect(verdictStory.scene(full).blackHole.radius).toBe(0)
  })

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
    expect([T32.answers, T32.listen, T32.dock, T32.from, T32.verdicts, T32.hint]).toEqual([
      120, 2400, 3600, 4100, 4300, 5500,
    ])
    // The listen line holds alone in the centre, then has moved up before the verdicts enter.
    expect(T32.dock - T32.listen).toBeGreaterThanOrEqual(1000)
    expect(T32.dock + T32.dockLen).toBeLessThanOrEqual(T32.verdicts)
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

/** The full fixture plus a web AI's verdicts (memory). */
function withMemoryVerdicts(verdicts: string[], aiName = 'ChatGPT'): ViewModel {
  return { ...full, 'memory-verdict': { ok: true, value: { verdicts, aiName } } }
}

describe('M9 web AI verdict', () => {
  const vm = withMemoryVerdicts(['你問的問題越來越好了。', '少道歉，多出手。', '<b>x</b>'])

  it('plays only with the web AI verdicts, agent data or not', () => {
    expect(memoryVerdictStory.id).toBe('memory-verdict')
    expect(memoryVerdictStory.act).toBe(2)
    expect(memoryVerdictStory.available(full)).toBe(false)
    expect(memoryVerdictStory.available(vm)).toBe(true)
    // The agent's page reads its own verdicts, never the web AI's.
    const noAgent = { ...fixtureViewModel('no-agent'), 'memory-verdict': vm['memory-verdict'] }
    expect(verdictStory.available(noAgent)).toBe(false)
    expect(memoryVerdictStory.available(noAgent)).toBe(true)
  })

  it('leads in without a count and names the web AI', () => {
    const v = verdictsValue(vm, 'memory')!
    expect(v.answers).toBeNull()
    expect(answersText(v)).toBe(memoryCopy.verdictLead.text.replace('{ai}', 'ChatGPT'))
    expect(verdictAnnounce(vm, 'memory')).toContain(
      act3Copy.verdictFrom.text.replace('{agent}', 'ChatGPT'),
    )
  })

  it('keeps its pick apart from the agent pick, for the Chat card', async () => {
    const p = await mountAct3([memoryVerdictStory], vm)
    expect(p.item()).toBe('memory-verdict')
    frames(interactiveLengths({ kind: 'interactive', ...memoryVerdictStory.interactive }).introMs)
    await settle()
    const radios = screen.getAllByRole('radio')
    expect(radios).toHaveLength(3)
    expect(document.querySelector('[data-page="memory-verdict"] b')).toBeNull()
    fireEvent.click(radios[1]!)
    await settle()
    expect(store.getState().selections.memoryVerdictIndex).toBe(1)
    expect(store.getState().selections.verdictIndex).toBeNull()
    const frame = memoryVerdictStory.shareFrame!(vm)
    expect(frame.storyId).toBe('memory-verdict')
    expect(frame.data.hero).toBe(quote('少道歉，多出手。'))
  })
})
