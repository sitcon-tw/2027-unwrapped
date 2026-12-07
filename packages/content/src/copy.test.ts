import { describe, expect, it } from 'vitest'

import { act1Copy } from '../copy/act1'
import { act2Copy } from '../copy/act2'
import { act3Copy } from '../copy/act3'
import { cardsCopy } from '../copy/cards'
import { flowCopy } from '../copy/flow'
import { memoryCopy } from '../copy/memory'
import { optinCopy } from '../copy/optin'
import { webaiCopy } from '../copy/webai'
import { type CopyDeck, graphemeLength } from './define-copy'

const decks: Record<string, CopyDeck> = {
  flow: flowCopy,
  act1: act1Copy,
  act2: act2Copy,
  act3: act3Copy,
  cards: cardsCopy,
  optin: optinCopy,
  webai: webaiCopy,
  memory: memoryCopy,
}

describe('graphemeLength', () => {
  it('counts grapheme clusters, not code units', () => {
    expect(graphemeLength('程式人')).toBe(3)
    expect(graphemeLength('👩‍💻')).toBe(1)
    expect(graphemeLength('é')).toBe(1)
  })
})

describe('copy decks', () => {
  const entries = Object.entries(decks).flatMap(([deck, copy]) =>
    Object.entries(copy).map(([key, entry]) => ({ id: `${deck}.${key}`, ...entry })),
  )

  it('has at least one entry per deck', () => {
    for (const copy of Object.values(decks)) expect(Object.keys(copy).length).toBeGreaterThan(0)
  })

  it.each(entries)('$id fits within its max', ({ text, max }) => {
    expect(max).toBeGreaterThan(0)
    expect(graphemeLength(text)).toBeLessThanOrEqual(max)
  })
})
