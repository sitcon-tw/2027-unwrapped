import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Payload } from '@unwrapped/codec'
import {
  buildViewModel,
  CARD_PIXELS,
  type CardSize,
  type GitHubSnapshot,
  type MemoryReport,
  type ViewModel,
} from '@unwrapped/model'
import { describe, expect, it } from 'vitest'

import type { CardLayout, LayoutNode, LayoutTemplate } from '@/cards/compositor'

import type { CardBData } from './card-b'
import type { CardCData } from './card-c'
import { SAFE } from './frame'
import { markIn } from './mark'
import { LAB_MEMORY } from '@/routes/story/lab/fixtures'

import { campaignUrl, cardEntries } from './specs'
import { artSlot, storyFrameTemplate } from './story-frame'

const ROLES = ['full', 'no-agent', 'no-github', 'github-only', 'sparse'] as const
const FIXTURES = join(import.meta.dirname, '../../../../../packages/model/fixtures')
const read = <T>(role: string, file: string): T | null => {
  const p = join(FIXTURES, role, file)
  return existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')) as T) : null
}
const NOW = Date.parse('2026-12-20T12:00:00+08:00')
function vmOf(
  role: string,
  question: string | null = null,
  memory: MemoryReport | null = null,
): ViewModel {
  return buildViewModel(
    read<Payload>(role, 'payload.json'),
    read<GitHubSnapshot>(role, 'github.json'),
    { now: NOW, nickname: 'nat', selections: { question }, memory },
  )
}

/** Every node's top edge (stack children laid out by their gaps are skipped). */
function tops(nodes: readonly LayoutNode[]): { type: string; y: number; text?: string }[] {
  return nodes
    .filter((n) => n.type !== 'safeAreaGuide' && n.type !== 'stack')
    .map((n) => ({ type: n.type, y: (n as { y: number }).y, text: (n as { text?: string }).text }))
}

function layoutOf(entry: ReturnType<typeof cardEntries>[number], size: CardSize): CardLayout {
  const t = entry.template as LayoutTemplate
  return t.layout(entry.specs[size], size, CARD_PIXELS[size])
}

describe('card specs from the fixtures', () => {
  it('full: C, B, A and the Leak card, in that order', () => {
    expect(cardEntries(vmOf('full')).map((e) => e.id)).toEqual(['C', 'B', 'A', 'LEAK'])
  })

  it('full: bento A, contrast B, emotional C', () => {
    const entries = cardEntries(vmOf('full'))
    const c = entries.find((e) => e.id === 'C')!.specs['9x16'].data as unknown as CardCData
    expect(c).toMatchObject({
      mode: 'agent',
      statValues: ['1,208', '23', '11'],
      url: 'https://sitcon.org/2027?utm_source=unwrapped&utm_medium=card&utm_content=card-c',
    })
    expect(c.title).toContain('Claude Code')
    const b = entries.find((e) => e.id === 'B')!.specs['9x16'].data as unknown as CardBData
    expect(b.code).toBe('HDMI')
    // The left column spells the code: H, D, M, I.
    expect(b.axisLabels.slice(0, 4).map((l) => l[0])).toEqual(['H', 'D', 'M', 'I'])
    expect(b.lineup).toContain('Claude Code')
    expect(b.anger).toContain('34%')
    expect(b.footnote).toContain('11/05')
    const a = entries.find((e) => e.id === 'A')!.specs['9x16'].data
    expect(a).toMatchObject({ commits: 1337 })
    expect(a.langNames).toContain('TS')
    expect(a.row2Values).toContain('58%')
  })

  it('every card carries its own utm_content', () => {
    for (const e of cardEntries(vmOf('full')))
      expect(e.specs['9x16'].utmContent).toBe(`card-${e.id.toLowerCase()}`)
  })

  it('github-only: the own question first, every other card a locked preview', () => {
    const entries = cardEntries(vmOf('github-only', 'Why is the sky blue?'))
    expect(entries.map((e) => [e.id, !!e.locked])).toEqual([
      ['C', false],
      ['B', true],
      ['A', true],
      ['LEAK', true],
    ])
    const c = entries[0]!.specs['9x16'].data as unknown as CardCData
    expect(c).toMatchObject({ mode: 'own-question', text: 'Why is the sky blue?', statValues: [] })
    // The previews carry sample data and say so in their alt text.
    expect((entries[1]!.specs['9x16'].data as unknown as CardBData).code).toBe('HDMI')
    expect(entries[1]!.alt).toContain('範例')
  })

  it('github-only without a question: nothing of their own, all four locked', () => {
    const entries = cardEntries(vmOf('github-only'))
    expect(entries.map((e) => e.id)).toEqual(['C', 'B', 'A', 'LEAK'])
    expect(entries.every((e) => e.locked)).toBe(true)
  })

  it('no-agent: A is theirs; B, C and the Leak card are locked previews', () => {
    const entries = cardEntries(vmOf('no-agent'))
    expect(entries.map((e) => [e.id, !!e.locked])).toEqual([
      ['A', false],
      ['C', true],
      ['B', true],
      ['LEAK', true],
    ])
  })

  it('full: nothing locked', () => {
    expect(cardEntries(vmOf('full')).some((e) => e.locked)).toBe(false)
  })

  it('no-agent: C shows the own question and the commit count, no whys', () => {
    const entries = cardEntries(vmOf('no-agent', 'How do compilers work?'))
    const c = entries.find((e) => e.id === 'C')!.specs['9x16'].data as unknown as CardCData
    expect(c).toMatchObject({ mode: 'own-question', text: 'How do compilers work?' })
    expect(c.statValues.length).toBe(1)
  })

  it('scenes are seeded per person and framed per size', () => {
    const full = cardEntries(vmOf('full'))
    const other = cardEntries(vmOf('no-github'))
    const c = full.find((e) => e.id === 'C')!
    expect(c.specs['9x16'].scene.seed).not.toBe(
      other.find((e) => e.id === 'C')!.specs['9x16'].scene.seed,
    )
    expect(c.specs['4x5'].scene.camera).not.toEqual(c.specs['9x16'].scene.camera)
    for (const e of full)
      for (const s of ['9x16', '4x5'] as const) {
        const scene = e.specs[s].scene
        expect(scene.mark042.orbit).toBeLessThan(scene.orbits.count)
      }
  })
})

describe('cards from a web AI memory', () => {
  it('agent and memory: the Chat card follows C, B stays from the agent data', () => {
    const entries = cardEntries(vmOf('full', null, LAB_MEMORY))
    expect(entries.map((e) => e.id)).toEqual(['C', 'CHAT', 'B', 'A', 'LEAK'])
    const chat = entries[1]!.specs['9x16'].data as unknown as CardCData
    expect(chat).toMatchObject({
      mode: 'chat',
      text: LAB_MEMORY.verdicts[0],
      statValues: [],
      warmthLine: null,
      url: 'https://sitcon.org/2027?utm_source=unwrapped&utm_medium=card&utm_content=card-chat',
    })
    expect(chat.title).toContain(LAB_MEMORY.aiName)
    expect(chat.note).toContain(LAB_MEMORY.aiName)
    expect((entries[2]!.specs['9x16'].data as unknown as CardBData).tag).toBe('Agent 人格')
  })

  it('memory only: the Chat card and B from what the web AI thinks, the agent C locked', () => {
    const vm = buildViewModel(null, null, { now: NOW, memory: LAB_MEMORY })
    const entries = cardEntries(vm)
    expect(entries.map((e) => [e.id, !!e.locked])).toEqual([
      ['CHAT', false],
      ['B', false],
      ['C', true],
      ['A', true],
      ['LEAK', true],
    ])
    const b = entries[1]!.specs['9x16'].data as unknown as CardBData
    expect(b.code).toBe(LAB_MEMORY.persona!.code)
    expect(b.kicker).toContain(LAB_MEMORY.aiName)
    expect(b.kicker).not.toContain('猜')
    expect(b).toMatchObject({ lineup: null, anger: null, collab: null })
    expect(b.footnote).toContain(LAB_MEMORY.aiName)
    expect(entries[1]!.alt).toContain(LAB_MEMORY.aiName)
  })

  it('memory only without axes: B leaves the axis rows out', () => {
    const memory = { ...LAB_MEMORY, persona: { ...LAB_MEMORY.persona!, axes: null } }
    const entries = cardEntries(buildViewModel(null, null, { now: NOW, memory }))
    const b = entries.find((e) => e.id === 'B')!
    expect((b.specs['9x16'].data as unknown as CardBData).axisLabels).toEqual([])
    // One dot (a pill) per axis row fewer than the same card with axes.
    const withAxes = cardEntries(buildViewModel(null, null, { now: NOW, memory: LAB_MEMORY }))
    const pills = (e: (typeof entries)[number]) =>
      layoutOf(e, '9x16').nodes.filter((n) => n.type === 'pill').length
    expect(pills(withAxes.find((e) => e.id === 'B')!) - pills(b)).toBe(4)
  })

  for (const e of cardEntries(buildViewModel(null, null, { now: NOW, memory: LAB_MEMORY })))
    for (const size of ['9x16', '4x5'] as const) {
      it(`memory-only ${e.id} ${size} keeps to the frame`, () => {
        const { height } = CARD_PIXELS[size]
        for (const n of tops(layoutOf(e, size).nodes)) {
          expect(n.y, `${n.type} ${n.text ?? ''}`).toBeGreaterThanOrEqual(size === '9x16' ? 90 : 0)
          expect(n.y, `${n.type} ${n.text ?? ''}`).toBeLessThan(
            size === '9x16' ? height - SAFE : height,
          )
        }
      })
    }
})

describe('layouts keep to the frame', () => {
  for (const role of ROLES) {
    const entries = cardEntries(vmOf(role, 'What should I ask?'))
    for (const e of entries)
      for (const size of ['9x16', '4x5'] as const) {
        it(`${role} ${e.id} ${size}`, () => {
          const layout = layoutOf(e, size)
          const { height } = CARD_PIXELS[size]
          for (const n of tops(layout.nodes)) {
            // 9:16: nothing above or below the IG safe lines.
            const lo = size === '9x16' ? 90 : 0
            expect(n.y, `${n.type} ${n.text ?? ''}`).toBeGreaterThanOrEqual(lo)
            expect(n.y, `${n.type} ${n.text ?? ''}`).toBeLessThan(
              size === '9x16' ? height - SAFE : height,
            )
          }
          expect(layout.scrims.length).toBeLessThanOrEqual(4)
        })
      }
  }
})

describe('URLs and untrusted text', () => {
  it('campaign URL has only the card name', () => {
    expect(campaignUrl('card-c')).toBe(
      'https://sitcon.org/2027?utm_source=unwrapped&utm_medium=card&utm_content=card-c',
    )
  })
  it('replacement patterns in a question stay literal', () => {
    const entries = cardEntries(vmOf('no-agent', '$& $1 {verdict}'))
    const c = entries.find((e) => e.id === 'C')!
    const nodes = layoutOf(c, '9x16').nodes
    const texts = nodes.flatMap((n) => ('text' in n ? [n.text] : []))
    expect(texts.some((t) => t.includes('$& $1 {verdict}'))).toBe(true)
  })
})

describe('story frame', () => {
  it('story frame: prologue has no act pill', () => {
    const layout = (storyFrameTemplate as LayoutTemplate).layout(
      {
        kind: 'story',
        storyId: 'prologue-computing',
        scene: cardEntries(vmOf('full'))[0]!.specs['9x16'].scene,
        data: {
          act: 0,
          kicker: 'k',
          hero: '30',
          heroUnit: 's',
          support: [],
          clue: null,
          badge: null,
          meter: 1,
        },
        utmContent: 'story-prologue-computing',
      },
      '9x16',
      CARD_PIXELS['9x16'],
    )
    expect(layout.nodes.some((n) => n.type === 'pill')).toBe(false)
  })
})

describe('042° mark', () => {
  it('lands inside every card, both sizes, for every fixture', () => {
    for (const role of ROLES)
      for (const e of cardEntries(vmOf(role, 'q')))
        for (const size of ['9x16', '4x5'] as const) {
          const { width, height } = CARD_PIXELS[size]
          const [x, y] = markIn(e.specs[size].scene, width, height)
          const at = `${role} ${e.id} ${size}: ${Math.round(x)},${Math.round(y)}`
          expect(x, at).toBeGreaterThan(width * 0.5)
          expect(x, at).toBeLessThan(width - 40)
          expect(y, at).toBeGreaterThan(size === '9x16' ? SAFE : 100)
          expect(y, at).toBeLessThan(size === '9x16' ? height - SAFE : height - 150)
        }
  })
})

describe('story frame art slot', () => {
  for (const size of ['9x16', '4x5'] as const)
    it(`never shares space with text (${size})`, () => {
      const layout = (storyFrameTemplate as LayoutTemplate).layout(
        {
          kind: 'story',
          storyId: 'top-project',
          scene: cardEntries(vmOf('full'))[0]!.specs[size].scene,
          data: {
            act: 1,
            kicker: 'A kicker long enough to wrap onto a second line of text in Z1 here',
            hero: 'Long-distance',
            heroUnit: null,
            support: ['one', 'two', 'three', 'four'],
            clue: 'clue',
            badge: 'badge',
            meter: null,
            illustration: 'badge-relation-long-distance',
            illustrationHoles: null,
          },
          utmContent: 'story-relationship-status',
        },
        size,
        CARD_PIXELS[size],
      )
      const slot = artSlot(size)
      for (const n of layout.nodes) {
        if (n.type === 'safeAreaGuide' || n.type === 'stack') continue
        const top = n.y
        const bottom =
          n.type === 'text'
            ? n.y + n.size * (n.lineHeight ?? 1.4) * (n.maxLines ?? 1)
            : n.type === 'bigNumber'
              ? n.y + n.size
              : n.type === 'pill'
                ? n.y + (n.height ?? n.size * 2)
                : n.y + 12
        const overlaps = bottom > slot.y && top < slot.y + slot.size
        expect(overlaps, `${n.type} ${'text' in n ? n.text : ''} ${top}-${bottom}`).toBe(false)
      }
    })
})
