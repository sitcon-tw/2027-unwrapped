import { act3Copy } from '@unwrapped/content/copy/act3'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CHEESE } from '@/assets/illustrations'
import { fixtureViewModel } from '@/routes/story/lab/fixtures'
import { loadIllustration } from '@/stories/common/illustration'

import { frames, mountAct3, settle, setupFrames } from '../../act3/common/player.test-helper'
import { holeOpen } from './cheese'
import { threeWhysStory } from './index'
import {
  BEAT_AT,
  BEAT_EXIT,
  beatNumber,
  beats,
  CHEESE_DIM,
  holeAt,
  holeCount,
  T31,
  threeWhysScene,
  whysAnnounce,
  whysValue,
} from './model'
import { act2Scene } from '../common/scene'

beforeEach(() => setupFrames())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const full = fixtureViewModel('full')

describe('3.1 three whys', () => {
  it.each([
    ['full', true],
    ['no-agent', false],
    ['no-github', true],
    ['github-only', false],
    ['sparse', true],
  ] as const)('available under %s: %s', (role, expected) => {
    expect(threeWhysStory.available(fixtureViewModel(role))).toBe(expected)
  })

  it('has one hole per why, at most 42', () => {
    expect(whysValue(full)!.why.count).toBe(70)
    expect(holeCount(whysValue(full)!)).toBe(42)
    expect(holeCount(whysValue(fixtureViewModel('sparse'))!)).toBe(1)
  })

  it('opens holes one by one from the first beat, 40ms apart; reduced motion all at once', () => {
    expect(holeAt(1)).toBe(T31.beat1)
    expect(holeAt(2) - holeAt(1)).toBe(40)
    expect(holeOpen(1, 3, T31.beat1 - 1, false)).toBe(0)
    expect(holeOpen(1, 3, T31.beat1 + 1000, false)).toBe(1)
    expect(holeOpen(3, 3, holeAt(3) - 1, false)).toBe(0)
    expect(holeOpen(4, 3, 99_999, false)).toBe(0)
    expect(holeOpen(3, 3, T31.beat1 + 1000, true)).toBe(1)
  })

  it('shows zero as an answer, and numbers with their units', () => {
    const sparse = beats(whysValue(fixtureViewModel('sparse'))!)
    expect(sparse.map(beatNumber)).toEqual([
      '11%',
      `0 ${act3Copy.timesUnit.text}`,
      `0 ${act3Copy.timesUnit.text}`,
    ])
  })

  it('announces all three numbers at once', () => {
    expect(whysAnnounce(full)).toBe(
      act3Copy.whyAnnounce.text
        .replace('{questions}', '1,208')
        .replace('{pct}', '6')
        .replace('{doubt}', '23')
        .replace('{override}', '58'),
    )
  })

  it('shares the cheese, the question count and the three numbers', () => {
    const frame = threeWhysStory.shareFrame!(full)
    expect(frame.storyId).toBe('three-whys')
    expect(frame.data.hero).toBe('1,208')
    expect(frame.data.heroUnit).toBe(act3Copy.whyQuestionsUnit.text)
    expect(frame.data.illustration).toBe(CHEESE)
    expect(frame.data.support).toHaveLength(3)
    expect(frame.data.act).toBe(2)
    expect(frame.scene.blackHole.radius).toBe(0)
  })

  it('opens the holes with progress, and only as many as there are whys', async () => {
    await loadIllustration(CHEESE)
    const p = await mountAct3([threeWhysStory], fixtureViewModel('sparse'))
    expect(p.item()).toBe('three-whys')
    await settle()
    const page = () => document.querySelector('[data-page="three-whys"]')!
    const open = (i: number) =>
      page().querySelector<SVGGElement>(`[data-hole="${i}"] [data-hole-state="open"]`)
    expect(page().querySelector('[data-holes]')?.getAttribute('data-holes')).toBe('1')
    expect(open(1)?.style.opacity).toBe('0')
    frames(T31.beat1 + 600)
    await settle()
    expect(open(1)?.style.opacity).toBe('1')
    expect(open(2)?.style.opacity).toBe('0')
    // The three beats replace each other in Z3.
    expect(page().textContent).toContain(act3Copy.whyKnow.text)
  })

  it('drops your planet below the cheese and dims fully behind it (V1-8)', () => {
    const base = act2Scene(full)
    const scene = threeWhysScene(full)
    // Act 2's sky: the black hole waits for act 3.
    expect(scene.blackHole.radius).toBe(0)
    expect(scene.camera.center.y).toBeGreaterThan(base.camera.center.y + 2)
    expect(threeWhysStory.scene(full)).toEqual(scene)
    expect(CHEESE_DIM.strength).toBe(1)
    // The rect sits inside Z2 (24%–60%), where the cheese is.
    expect(CHEESE_DIM.y).toBeGreaterThanOrEqual(0.24)
    expect(CHEESE_DIM.y + CHEESE_DIM.height).toBeLessThanOrEqual(0.6)
  })

  it('the third beat leaves when the row of three numbers arrives (V1-8)', () => {
    // Each beat leaves as the next thing in Z3/Z4 arrives; none stays on with the row.
    expect(BEAT_EXIT).toEqual([BEAT_AT[1], BEAT_AT[2], T31.row])
    BEAT_AT.forEach((at, i) => expect(BEAT_EXIT[i]).toBeGreaterThan(at))
  })
})
