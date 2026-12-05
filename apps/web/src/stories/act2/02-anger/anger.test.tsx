import { act2Copy } from '@unwrapped/content/copy/act2'
import type { AngerReasonsVM } from '@unwrapped/model'
import { cleanup } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { fixtureViewModel } from '@/routes/story/lab/fixtures'

import { renderStory } from '../test-utils'
import { AngerReasons } from './anger'
import { angerReasonsStory } from './index'
import { angerValue, hourDensity, inPeak, loopText, peakText, quoteText, topReason } from './model'

afterEach(cleanup)

const full = () => angerValue(fixtureViewModel('full'))!

describe('2.2 anger reasons', () => {
  it('quotes the top reason with its share, never a raw code', () => {
    const a = full()
    expect(topReason(a)).toEqual({ text: act2Copy.angerUnchanged.text, pct: 34 })
    expect(quoteText(a)).toBe(
      act2Copy.angerQuote.text.replace('{reason}', act2Copy.angerUnchanged.text),
    )
  })

  it('skips OTHER and unknown codes for the quote', () => {
    const a: AngerReasonsVM = {
      ...full(),
      reasons: [
        { code: 'OTHER', id: 0, share: 500, count: 50 },
        { code: 'TOO_SLOW', id: 11, share: 300, count: 30 },
      ],
    }
    expect(topReason(a)?.text).toBe(act2Copy.angerTooSlow.text)
  })

  it('states the peak ratio, and drops ring and sentence without a peak', () => {
    const a = full()
    expect(peakText(a)).toBe(
      act2Copy.angerPeak.text.replace('{from}', '1').replace('{to}', '3').replace('{ratio}', '3.2'),
    )
    expect(inPeak(a, 1)).toBe(true)
    expect(inPeak(a, 3)).toBe(false)
    expect(hourDensity(a)).toHaveLength(24)
    expect(Math.max(...hourDensity(a))).toBe(1)
    const flat = { ...a, peak: null }
    expect(peakText(flat)).toBeNull()
    const vm = fixtureViewModel('full')
    const s = vm['anger-reasons']
    if (!s.ok) throw new Error('fixture')
    const { container } = renderStory(AngerReasons, {
      ...vm,
      'anger-reasons': { ok: true, value: flat },
    })
    expect(container.textContent).not.toContain(act2Copy.angerPeak.text.slice(-1))
    expect(container.querySelector('[data-zone="z3"]')).toBeNull()
  })

  it('shows the longest loop only from 4 rounds', () => {
    expect(loopText(full())).toBe(act2Copy.angerLoop.text.replace('{rounds}', '11'))
    expect(loopText({ ...full(), longestLoop: null })).toBeNull()
  })

  it('announces label, reason, share and the peak; shares quote and peak', () => {
    const vm = fixtureViewModel('full')
    const text = angerReasonsStory.announce(vm)
    expect(text).toContain(act2Copy.angerUnchanged.text)
    expect(text).toContain('34%')
    const frame = angerReasonsStory.shareFrame!(vm)
    expect(frame.data.heroUnit).toBe('34%')
    expect(frame.data.support).toEqual([peakText(full())])
  })
})
