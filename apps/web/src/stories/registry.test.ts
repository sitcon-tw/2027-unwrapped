import { buildViewModel, STORY_IDS } from '@unwrapped/model'
import { describe, expect, it } from 'vitest'

import { FIXTURES, LAB_MEMORY } from '@/routes/story/lab/fixtures'
import { buildPlaylist } from '@/stories/engine/playlist'

import { stories } from './registry'

/** What plays, act cards as `X<act>`. */
function played(vm: Parameters<typeof buildPlaylist>[1]): string[] {
  return buildPlaylist(stories, vm).map((i) => (i.kind === 'act' ? `X${i.act}` : i.story.id))
}

describe('story registry', () => {
  it('collects every story once, in STORY_IDS order', () => {
    expect(stories.map((s) => s.id)).toEqual([...STORY_IDS])
  })

  it('each source closes with its own verdict before act 3', () => {
    const ids = stories.map((s) => s.id)
    const at = (id: (typeof ids)[number]) => ids.indexOf(id)
    expect(at('universe-twin')).toBeLessThan(at('three-whys'))
    expect(at('three-whys')).toBe(at('agent-verdict') - 1)
    expect(at('agent-verdict')).toBeLessThan(at('memory-portrait'))
    expect(at('memory-persona')).toBe(at('memory-verdict') - 1)
    expect(at('memory-verdict')).toBe(at('memory-unasked') - 1)
    expect(at('memory-unasked')).toBe(at('bring-your-question') - 1)
  })

  it('agent and memory: one act 2 card, then the agent part, then the memory part, then X3', () => {
    const { payload, github } = FIXTURES.full
    const both = buildViewModel(payload, github, { memory: LAB_MEMORY })
    const order = played(both)
    expect(order.filter((i) => i === 'X2')).toHaveLength(1)
    expect(order.filter((i) => i === 'X3')).toHaveLength(1)
    const slice = order.slice(order.indexOf('three-whys'), order.indexOf('X3') + 1)
    expect(slice[0]).toBe('three-whys')
    expect(slice[1]).toBe('agent-verdict')
    expect(slice[2]).toBe('memory-portrait')
    expect(slice.slice(-3)).toEqual(['memory-verdict', 'memory-unasked', 'X3'])
  })

  it('memory only: act 2 is the memory part with its verdict', () => {
    const order = played(buildViewModel(null, null, { memory: LAB_MEMORY }))
    expect(order).not.toContain('agent-verdict')
    expect(order).not.toContain('three-whys')
    expect(order.slice(order.indexOf('memory-persona'))).toEqual([
      'memory-persona',
      'memory-verdict',
      'memory-unasked',
      'X3',
      'bring-your-question',
      'credits',
    ])
  })
})
