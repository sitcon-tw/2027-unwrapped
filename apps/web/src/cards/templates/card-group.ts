import { cardsCopy } from '@unwrapped/content/copy/cards'

import { defineLayoutTemplate, type LayoutNode } from '@/cards/compositor'

import { readData } from './data'
import { fill, fitSize, formatCount } from './format'
import { by, footer, footerScrim, geometry, header, INNER, MX, scrimPx } from './frame'

/**
 * Group card (storyboard K-G). The layout is C6a's; C7 fills the data from the
 * group API with `groupCardSpec`. `name` and `topQuestion` are untrusted text.
 */
export interface CardGroupData {
  /** Group (club, school, community) name. */
  name: string
  members: number
  /** Persona codes present in the group, most members first, at most 16. */
  types: string[]
  /** Members per entry of `types`. */
  typeCounts: number[]
  commits: number
  /** Most asked question type, already a display label; null when unknown. */
  topQuestion: string | null
}

const COLS = 4

/** Star field of persona types: one dot per type, area by member count, code underneath. */
function typeField(d: CardGroupData, top: number, cell: number): LayoutNode[] {
  const types = d.types.slice(0, 16)
  const maxCount = Math.max(1, ...d.typeCounts)
  const colW = INNER / COLS
  return types.flatMap((code, i): LayoutNode[] => {
    const count = d.typeCounts[i] ?? 1
    const r = 8 + 26 * Math.sqrt(Math.max(0, count) / maxCount)
    const cx = MX + colW * (i % COLS) + colW / 2
    const cy = top + Math.floor(i / COLS) * cell + 36
    return [
      {
        type: 'pill',
        x: cx - r,
        y: cy - r,
        text: '',
        size: r,
        height: r * 2,
        paddingX: r,
        filled: true,
        color: i === 0 ? 'lavender' : { color: 'cream', alpha: 0.75 },
      },
      {
        type: 'text',
        x: cx - colW / 2,
        y: cy + 42,
        width: colW,
        text: code,
        size: 26,
        weight: 700,
        letterSpacing: 4,
        maxLines: 1,
        align: 'center',
        color: { color: 'cream', alpha: 0.85 },
      },
    ]
  })
}

export const cardGroupTemplate = defineLayoutTemplate<'GROUP'>({
  kind: 'GROUP',
  sizes: ['9x16', '4x5'],
  layout(spec, size) {
    const d = readData<CardGroupData>(spec)
    const g = geometry(size)
    const kicker = fill(cardsCopy.groupKicker.text, { group: d.name })
    const kickerSize = fitSize(kicker, INNER, by(g, 72, 64), 44)
    const fieldTop = by(g, 560, 360)
    const rows = Math.max(1, Math.ceil(Math.min(16, d.types.length) / COLS))
    const cell = by(g, 128, 104)
    const statsTop = fieldTop + rows * cell + by(g, 50, 20)
    const nodes: LayoutNode[] = [
      ...header(g, cardsCopy.tagGroup.text, 'lavender'),
      {
        type: 'text',
        x: MX,
        y: g.top + 20,
        width: INNER,
        text: kicker,
        size: kickerSize,
        weight: 900,
        lineHeight: 1.25,
        maxLines: 2,
      },
      {
        type: 'text',
        x: MX,
        y: g.top + 20 + kickerSize * 2.5 + 10,
        width: INNER,
        text: fill(cardsCopy.groupMembers.text, { count: formatCount(d.members) }),
        size: 34,
        maxLines: 1,
        color: { color: 'cream', alpha: 0.85 },
      },
      ...typeField(d, fieldTop, cell),
      {
        type: 'bigNumber',
        x: MX,
        y: statsTop,
        width: INNER,
        value: formatCount(d.commits),
        size: fitSize(formatCount(d.commits), INNER - 260, by(g, 112, 96), 56),
        unit: { text: cardsCopy.groupCommits.text, size: 34, weight: 500, placement: 'after' },
      },
      ...(d.topQuestion
        ? [
            {
              type: 'text',
              x: MX,
              y: statsTop + by(g, 140, 116),
              width: INNER,
              text: fill(cardsCopy.groupTopQuestion.text, { type: d.topQuestion }),
              size: 36,
              weight: 700,
              maxLines: 1,
            } satisfies LayoutNode,
          ]
        : []),
      ...footer(g, 'short', spec.utmContent),
    ]
    return {
      scrims: [scrimPx(g, g.top - 20, statsTop + 220 - g.top, 0.55), footerScrim(g)],
      nodes,
    }
  },
})
