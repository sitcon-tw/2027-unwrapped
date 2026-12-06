import { act2Copy } from '@unwrapped/content/copy/act2'
import { cleanup } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { fixtureViewModel } from '@/routes/story/lab/fixtures'

import { renderStory } from '../test-utils'
import { CollabStyles } from './collab'
import { collabStylesStory } from './index'
import { collabArcs, collabValue, LABEL_GAP, legendTurns, typeLine, typeName } from './model'

afterEach(cleanup)

describe('2.3 collaboration styles', () => {
  it('names the top style and its one-liner', () => {
    const c = collabValue(fixtureViewModel('full'))!
    expect(typeName(c.top.code)).toBe(`${act2Copy.collabSupervise.text}型`)
    expect(typeLine(c.top.code)).toBe(act2Copy.collabSuperviseLine.text)
  })

  it('splits the orbit into one arc per style, in order, sized by share', () => {
    const c = collabValue(fixtureViewModel('full'))!
    const arcs = collabArcs(c)
    expect(arcs).toHaveLength(7)
    expect(arcs[0]?.top).toBe(true)
    expect(arcs.filter((a) => a.top)).toHaveLength(1)
    for (let i = 1; i < arcs.length; i++) expect(arcs[i]!.from).toBeGreaterThan(arcs[i - 1]!.to)
    expect(arcs.at(-1)!.to).toBeLessThanOrEqual(1)
    const len = (i: number) => arcs[i]!.to - arcs[i]!.from
    expect(len(0)).toBeGreaterThan(len(1))
  })

  it('spreads the names of small neighbouring arcs so they never stack', () => {
    const others = collabArcs(collabValue(fixtureViewModel('full'))!).filter((a) => !a.top)
    const turns = legendTurns(others)
    for (let i = 1; i < turns.length; i++)
      expect(turns[i]! - turns[i - 1]!).toBeGreaterThanOrEqual(LABEL_GAP - 1e-9)
  })

  it('labels the other six arcs by name, without percentages', () => {
    const { container } = renderStory(CollabStyles, fixtureViewModel('full'))
    const labels = [...container.querySelectorAll('svg text')].map((t) => t.textContent)
    expect(labels).toHaveLength(6)
    expect(labels.some((t) => t?.includes('%'))).toBe(false)
  })

  it('announces share and type, then the one-liner', () => {
    const text = collabStylesStory.announce(fixtureViewModel('full'))
    expect(text).toContain('41%')
    expect(text).toContain(act2Copy.collabSuperviseLine.text)
  })
})

describe('2.3 typical session', () => {
  it('describes one session of the top style', async () => {
    const { collabValue, exampleLines } = await import('./model')
    const c = collabValue(fixtureViewModel('full'))!
    expect(exampleLines(c)).toEqual([
      '最典型的一次：11/21 22:40',
      '3 小時 42 分・41 則訊息・打斷它 19 次',
    ])
    expect(exampleLines({ ...c, example: null })).toBeNull()
  })
})
