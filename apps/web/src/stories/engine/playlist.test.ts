import type { StoryDefinition, StoryId } from '@unwrapped/model'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { demoViewModel } from './demo/demo-vm'
import {
  buildPlaylist,
  nextActIndex,
  nextIndex,
  prevActIndex,
  prevIndex,
  storyItems,
  timelineOf,
} from './playlist'

function story(id: StoryId, act: 0 | 1 | 2 | 3, available = true): StoryDefinition {
  return {
    id,
    act,
    duration: 6000,
    available: () => available,
    scene: () => {
      throw new Error('unused')
    },
    prepare: () => Promise.resolve(),
    Component: () => null,
    announce: () => id,
  }
}

const vm = demoViewModel
const keys = (items: { key: string }[]) => items.map((i) => i.key)

afterEach(() => vi.restoreAllMocks())

describe('buildPlaylist', () => {
  it('inserts an act card before acts 1–3 but not the prologue', () => {
    const items = buildPlaylist(
      [
        story('prologue-computing', 0),
        story('first-answer', 1),
        story('tech-age', 1),
        story('agent-lineup', 2),
        story('three-whys', 3),
      ],
      vm,
    )
    expect(keys(items)).toEqual([
      'prologue-computing',
      'act-1',
      'first-answer',
      'tech-age',
      'act-2',
      'agent-lineup',
      'act-3',
      'three-whys',
    ])
  })

  it('drops unavailable stories: no page, no segment, no card for an empty act', () => {
    const items = buildPlaylist(
      [story('first-answer', 1, false), story('tech-age', 1, false), story('agent-lineup', 2)],
      vm,
    )
    expect(keys(items)).toEqual(['act-2', 'agent-lineup'])
    expect(storyItems(items).map((s) => s.segment)).toEqual([0])
  })

  it('treats a throwing available() as unavailable', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const broken = {
      ...story('tech-age', 1),
      available: () => {
        throw new Error('x')
      },
    }
    expect(keys(buildPlaylist([broken, story('agent-lineup', 2)], vm))).toEqual([
      'act-2',
      'agent-lineup',
    ])
  })

  it('times act cards at 1.6s and the act-3 card at 3.2s', () => {
    const items = buildPlaylist([story('first-answer', 1), story('three-whys', 3)], vm)
    expect(timelineOf(items[0]!)).toEqual({ kind: 'timed', durationMs: 1600 })
    expect(timelineOf(items[2]!)).toEqual({ kind: 'timed', durationMs: 3200 })
  })
})

describe('navigation', () => {
  const items = buildPlaylist(
    [
      story('prologue-computing', 0),
      story('first-answer', 1),
      story('tech-age', 1),
      story('agent-lineup', 2),
      story('anger-reasons', 2),
    ],
    vm,
  )
  // 0 prologue, 1 act-1, 2 first-answer, 3 tech-age, 4 act-2, 5 agent-lineup, 6 anger-reasons

  it('steps forward through act cards and back over them', () => {
    expect(nextIndex(items, 0)).toBe(1)
    expect(nextIndex(items, 6)).toBeNull()
    expect(prevIndex(items, 5)).toBe(3)
    expect(prevIndex(items, 2)).toBe(0)
    expect(prevIndex(items, 0)).toBeNull()
  })

  it('jumps to the next act card and back to the previous act start', () => {
    expect(nextActIndex(items, 2)).toBe(4)
    expect(nextActIndex(items, 6)).toBeNull()
    expect(prevActIndex(items, 6)).toBe(2)
    expect(prevActIndex(items, 3)).toBe(0)
    expect(prevActIndex(items, 0)).toBeNull()
  })
})
