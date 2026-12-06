import { act2Copy } from '@unwrapped/content/copy/act2'
import type { MostlyHarmlessVM, ViewModel } from '@unwrapped/model'
import { cleanup } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { fixtureViewModel } from '@/routes/story/lab/fixtures'

import { renderStory } from '../test-utils'
import { mostlyHarmlessStory } from './index'
import { MostlyHarmless } from './leak'
import {
  exampleLine,
  leakValue,
  ROTATE_URL,
  stampIllustration,
  stampLevel,
  typeRows,
} from './model'

afterEach(cleanup)

const vm = fixtureViewModel('full')
const full = () => leakValue(vm)!
const withLeak = (value: MostlyHarmlessVM): ViewModel => ({
  ...vm,
  'mostly-harmless': { ok: true, value },
})

describe('2.4 Mostly Harmless?', () => {
  it('prints at most five detail lines with dictionary labels', () => {
    const rows = typeRows(full())
    expect(rows).toHaveLength(5)
    expect(rows[0]).toEqual({ label: 'OpenAI key', count: 7 })
    expect(rows.some((r) => /^[A-Z_]+$/.test(r.label))).toBe(false)
  })

  it('splits pasted from read, stamps the level, ends with the rotation link', () => {
    const { container } = renderStory(MostlyHarmless, vm)
    const text = container.textContent ?? ''
    expect(text).toContain(act2Copy.leakPasted.text)
    expect(text).toContain(act2Copy.leakRead.text)
    expect(text).toContain(act2Copy.leakLevelRotate.text)
    const link = container.querySelector('a')!
    expect(link.getAttribute('href')).toBe(ROTATE_URL)
    expect(link.getAttribute('rel')).toContain('noopener')
    expect(link.textContent).toBe(act2Copy.leakRotateLink.text)
  })

  it('never says "safe" next to real findings, even when an example key was also seen (V1-4)', () => {
    const mixed = { ...full(), exampleKeySeen: true, onlyExampleKeys: false }
    expect(stampLevel(mixed)).not.toBe('MOSTLY_HARMLESS')
    expect(exampleLine(mixed)).toBeNull()
    expect(exampleLine({ ...full(), exampleKeySeen: false })).toBeNull()
    const { container } = renderStory(MostlyHarmless, withLeak(mixed))
    expect(container.textContent).not.toContain(act2Copy.leakExampleOnly.text)
    const frame = mostlyHarmlessStory.shareFrame!(withLeak(mixed))
    expect(JSON.stringify(frame.data)).not.toContain(act2Copy.leakExampleOnly.text)
  })

  it('zero findings: "none at all", Harmless stamp, no sources or details', () => {
    const zero = {
      ...full(),
      total: 0,
      bySource: { pasted: 0, agentRead: 0, shell: 0 },
      byType: [],
      exampleKeySeen: false,
    }
    expect(stampLevel(zero)).toBe('MOSTLY_HARMLESS')
    const { container } = renderStory(MostlyHarmless, withLeak(zero))
    const text = container.textContent ?? ''
    expect(text).toContain(act2Copy.leakZero.text)
    expect(text).not.toContain(act2Copy.leakPasted.text)
  })

  it('only example keys: Harmless stamp plus the example line', () => {
    const only = { ...full(), total: 0, onlyExampleKeys: true, exampleKeySeen: true }
    expect(stampLevel(only)).toBe('MOSTLY_HARMLESS')
    expect(typeRows(only)).toEqual([])
    expect(exampleLine(only)).toBe(act2Copy.leakExampleOnly.text)
    const { container } = renderStory(MostlyHarmless, withLeak(only))
    expect(container.textContent).toContain(act2Copy.leakExampleOnly.text)
    const frame = mostlyHarmlessStory.shareFrame!(withLeak(only))
    expect(JSON.stringify(frame.data)).toContain(act2Copy.leakExampleOnly.text)
  })

  it('shares total, details and stamp but never the two source lines', () => {
    const frame = mostlyHarmlessStory.shareFrame!(vm)
    const all = JSON.stringify(frame.data)
    expect(all).not.toContain(act2Copy.leakPasted.text)
    expect(all).not.toContain(act2Copy.leakRead.text)
    expect(frame.data.hero).toBe('23')
    expect(frame.data.badge).toBe(act2Copy.leakLevelRotate.text)
    expect(frame.data.illustration).toBe(stampIllustration('DONT_PANIC'))
  })

  it('announces the split and the level', () => {
    const text = mostlyHarmlessStory.announce(vm)
    expect(text).toContain('23')
    expect(text).toContain(act2Copy.leakLevelRotate.text)
  })
})

describe('2.4 the worst one', () => {
  it('names the most dangerous group', async () => {
    const { leakValue, worstText } = await import('./model')
    const l = leakValue(fixtureViewModel('full'))!
    expect(worstText(l)).toMatch(/^最要注意的一把：/)
    expect(worstText({ ...l, worst: null })).toBeNull()
  })
})
