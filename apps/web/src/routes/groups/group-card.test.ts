import codesDict from '@unwrapped/codec/dict/codes.json' with { type: 'json' }
import { CARD_PIXELS } from '@unwrapped/model'
import { describe, expect, it } from 'vitest'

import type { LayoutTemplate } from '@/cards/compositor'
import { cardGroupTemplate, groupCardSpec } from '@/cards/templates'

import { groupCardData, OTHER_PERSONA } from './group-card'
import type { GroupAggregate } from './groups-api'

const label = (id: number) => codesDict.question.entries.find((e) => e.id === id)!.label
const OTHER = label(0)

const group = (over: Partial<GroupAggregate> = {}): GroupAggregate => ({
  code: 'ABCD2345',
  name: 'SITCON',
  members: 12,
  personas: [
    { persona: 'HDMI', count: 4 },
    { persona: 'LAFJ', count: 3 },
    { persona: OTHER_PERSONA, count: 5 },
  ],
  commits: 4200,
  question_types: [
    { code: 1, count: 6 },
    { code: 0, count: 6 },
  ],
  ...over,
})

describe('group card from the k-anonymous aggregate (D3-10)', () => {
  it('puts the merged "other" bucket last, labelled from codes.json, never the raw key', () => {
    const d = groupCardData(group())
    expect(d.types).toEqual(['HDMI', 'LAFJ', OTHER])
    expect(d.typeCounts).toEqual([4, 3, 5])
    expect(d.types).not.toContain(OTHER_PERSONA)
  })

  it('names a real question type over code 0, and falls back to the OTHER label', () => {
    expect(groupCardData(group()).topQuestion).toBe(label(1))
    const onlyOther = groupCardData(group({ question_types: [{ code: 0, count: 10 }] }))
    expect(onlyOther.topQuestion).toBe(OTHER)
    expect(groupCardData(group({ question_types: [] })).topQuestion).toBeNull()
  })

  it('keeps at most 16 dots with "other" among them', () => {
    const many = Array.from({ length: 18 }, (_, i) => ({
      persona: `H${i % 2 ? 'D' : 'A'}${i % 3 ? 'M' : 'F'}${i % 5 ? 'I' : 'J'}`,
      count: 30 - i,
    }))
    const d = groupCardData(group({ personas: [{ persona: OTHER_PERSONA, count: 2 }, ...many] }))
    expect(d.types).toHaveLength(16)
    expect(d.types.at(-1)).toBe(OTHER)
  })

  it('lays the card out with the "other" label under its dot and the rounded commits', () => {
    const spec = groupCardSpec(groupCardData(group({ commits: 4200 })), { seed: 1 })
    const { nodes } = (cardGroupTemplate as LayoutTemplate).layout(
      spec,
      '9x16',
      CARD_PIXELS['9x16'],
    )
    const texts = nodes.flatMap((n) => ('text' in n && typeof n.text === 'string' ? [n.text] : []))
    expect(texts).toContain(OTHER)
    expect(texts).not.toContain(OTHER_PERSONA)
    expect(JSON.stringify(nodes)).toContain('4,200')
  })
})
