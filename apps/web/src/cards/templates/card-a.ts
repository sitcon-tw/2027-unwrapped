import { cardsCopy } from '@unwrapped/content/copy/cards'

import { defineLayoutTemplate, type LayoutNode } from '@/cards/compositor'

import { readData } from './data'
import { fitText, sizeSteps } from './fit'
import { fitSize, formatCount } from './format'
import { backedPill, by, footer, footerScrim, geometry, header, INNER, MX, scrimPx } from './frame'

/** A 程式人格卡 (storyboard K-A, CONCEPT.jpg A). Every string is resolved by specs.ts. */
export interface CardAData {
  name: string
  /** `discipline · era`; country and region are never on the card. */
  meta: string
  /** Whole percent. */
  similarity: number
  /** 0..2 reason sentences. */
  reasons: string[]
  commits: number
  /** e.g. "TS 48%"; null without languages. */
  language: string | null
  /** Whole percent of commits after midnight. */
  lateNight: number
  /** Relationship status name; null when the story had too little data. */
  relation: string | null
}

const STAT_COLS = [
  { dx: 0, width: 230 },
  { dx: 250, width: 300 },
  { dx: 570, width: 300 },
] as const

export const cardATemplate = defineLayoutTemplate<'A'>({
  kind: 'A',
  sizes: ['9x16', '4x5'],
  layout(spec, size) {
    const d = readData<CardAData>(spec)
    const g = geometry(size)
    // Long names step down to the format's minimum on up to two lines, never cut (fit.ts).
    const name = fitText(d.name, {
      sizes: sizeSteps(by(g, 96, 84), by(g, 56, 50)),
      width: INNER,
      height: by(g, 160, 140),
      maxLines: 2,
      weight: 900,
      lineHeight: 1.2,
    })
    const statsY = by(g, 1040, 700)
    const valueSize = by(g, 72, 64)

    const stats: { value: string; label: string }[] = [
      { value: formatCount(d.commits), label: cardsCopy.aCommits.text },
      ...(d.language ? [{ value: d.language, label: cardsCopy.aTopLanguage.text }] : []),
      { value: `${d.lateNight}%`, label: cardsCopy.aAfterMidnight.text },
    ]
    const statNodes: LayoutNode[] = stats.flatMap((s, i) => {
      const col = STAT_COLS[i]!
      const vs = fitSize(s.value, col.width, valueSize, 28)
      return [
        {
          type: 'text',
          x: MX + col.dx,
          // Same baseline for every column whatever its fitted size.
          y: statsY + (valueSize - vs) * 0.98,
          width: col.width,
          text: s.value,
          size: vs,
          weight: 900,
          lineHeight: 1.2,
          maxLines: 1,
        },
        {
          type: 'text',
          x: MX + col.dx,
          y: statsY + valueSize * 1.2 + 4,
          width: col.width,
          text: s.label,
          size: 27,
          maxLines: 1,
          color: { color: 'cream', alpha: 0.85 },
        },
      ]
    })

    const relationY = by(g, 1215, 860)
    const nodes: LayoutNode[] = [
      ...header(g, cardsCopy.tagA.text, 'orbit'),
      {
        type: 'stack',
        x: MX,
        y: g.top,
        children: [
          {
            type: 'text',
            x: 0,
            y: 0,
            width: INNER,
            text: cardsCopy.aKicker.text,
            size: 36,
            maxLines: 1,
            color: { color: 'cream', alpha: 0.85 },
          },
          {
            type: 'text',
            x: 0,
            y: by(g, 18, 10),
            width: INNER,
            text: d.name,
            size: name.size,
            weight: 900,
            lineHeight: 1.2,
            maxLines: name.maxLines,
          },
          {
            type: 'text',
            x: 0,
            y: 10,
            width: INNER,
            text: d.meta,
            size: 32,
            maxLines: 1,
            color: { color: 'cream', alpha: 0.8 },
          },
          {
            type: 'bigNumber',
            x: 0,
            y: by(g, 36, 22),
            width: INNER,
            value: `${d.similarity}%`,
            size: by(g, 160, 128),
            letterSpacing: -2,
            color: 'celestial',
            unit: {
              text: cardsCopy.aSimilarity.text,
              size: 34,
              weight: 500,
              color: 'cream',
              placement: 'after',
            },
          },
          ...d.reasons.slice(0, 2).map((r, i): LayoutNode => ({
            type: 'text',
            x: 0,
            y: i === 0 ? by(g, 30, 20) : 8,
            width: INNER,
            text: `· ${r}`,
            size: by(g, 38, 34),
            maxLines: 1,
          })),
        ],
      },
      ...statNodes,
      ...(d.relation
        ? backedPill({
            x: MX,
            y: relationY,
            text: `${cardsCopy.aRelation.text} | ${d.relation}`,
            size: 32,
            height: 68,
            color: 'orbit',
          })
        : []),
      {
        type: 'text',
        x: MX,
        y: relationY + by(g, 104, 92),
        width: INNER,
        text: cardsCopy.aDisclaimer.text,
        size: 22,
        maxLines: 1,
        color: { color: 'cream', alpha: 0.6 },
      },
      ...footer(g, 'short'),
    ]
    return {
      scrims: [scrimPx(g, g.top - 30, relationY + 150 - g.top, 0.6, 0, 940), footerScrim(g)],
      nodes,
    }
  },
})
