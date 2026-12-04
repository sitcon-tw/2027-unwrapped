import { cardsCopy } from '@unwrapped/content/copy/cards'

import { defineLayoutTemplate, type LayoutNode, type TextNode } from '@/cards/compositor'

import { readData } from './data'
import { fitSize } from './format'
import { by, footer, footerScrim, geometry, header, INNER, MX, scrimPx, W } from './frame'

/** B Agent 人格卡 (storyboard K-B, CONCEPT.jpg B). Every string is resolved by specs.ts. */
export interface CardBData {
  code: string
  name: string
  line: string
  /**
   * Left labels then right labels, four rows: [l0..l3, r0..r3]. The left label is always the
   * user's letter, so the left column spells the code top to bottom (CONCEPT.jpg B).
   */
  axisLabels: string[]
  /** Dot position per row, 0 = the user's (left) pole, 1 = the other pole. */
  axisValues: number[]
  /** Full "最常生氣" line; null on the quiz edition or without semantic data. */
  anger: string | null
  /** Full "最常的合作" line; null likewise. */
  collab: string | null
  /** Z4: "真人 INFP · 資料期間 11/05–12/05", either part optional; null when both are absent. */
  footnote: string | null
  quiz: boolean
}

/** Track from the end of the left labels to the start of the right ones (CONCEPT: 349..733). */
const TRACK_X = 349
const TRACK_W = 384

function axisRows(d: CardBData, top: number, step: number, labelSize: number): LayoutNode[] {
  const nodes: LayoutNode[] = []
  for (let i = 0; i < 4; i++) {
    const left = d.axisLabels[i] ?? ''
    const right = d.axisLabels[i + 4] ?? ''
    const y = top + i * step
    const mid = y + labelSize * 0.72
    const label = (text: string, side: 'left' | 'right'): TextNode => ({
      type: 'text',
      x: side === 'left' ? MX : TRACK_X + TRACK_W + 20,
      y,
      width: side === 'left' ? TRACK_X - MX - 20 : W - MX - (TRACK_X + TRACK_W + 20),
      text,
      size: labelSize,
      maxLines: 1,
      align: side,
      color: { color: 'cream', alpha: side === 'left' ? 0.95 : 0.7 },
    })
    // The user's letter starts the left label: drawn again on top in Lavender.
    const letter: TextNode = { ...label(left.slice(0, 1), 'left'), color: 'lavender' }
    nodes.push(
      label(left, 'left'),
      letter,
      label(right, 'right'),
      {
        type: 'divider',
        x: TRACK_X,
        y: mid - 1,
        width: TRACK_W,
        thickness: 3,
        color: { color: 'cream', alpha: 0.3 },
      },
      {
        // A filled pill with no label and equal padding is a dot.
        type: 'pill',
        x: TRACK_X + Math.min(1, Math.max(0, d.axisValues[i] ?? 0.5)) * TRACK_W - 13,
        y: mid - 13,
        text: '',
        size: 13,
        height: 26,
        paddingX: 13,
        filled: true,
        color: 'lavender',
      },
    )
  }
  return nodes
}

export const cardBTemplate = defineLayoutTemplate<'B'>({
  kind: 'B',
  sizes: ['9x16', '4x5'],
  layout(spec, size) {
    const d = readData<CardBData>(spec)
    const g = geometry(size)
    const tag = d.quiz
      ? `${cardsCopy.tagB.text} · ${cardsCopy.quizEdition.text}`
      : cardsCopy.tagB.text
    const axesTop = by(g, 921, 604)
    const step = by(g, 56, 50)
    const lines = [d.anger, d.collab].filter((l): l is string => !!l)
    const linesTop = axesTop + step * 4 + by(g, 50, 30)
    const lineStep = by(g, 60, 52)
    const footnoteY = linesTop + lines.length * lineStep + (lines.length ? by(g, 18, 10) : 0)

    const nodes: LayoutNode[] = [
      ...header(g, tag, 'lavender'),
      {
        type: 'text',
        x: MX,
        y: g.top + 5,
        width: INNER,
        text: cardsCopy.bKicker.text,
        size: by(g, 36, 34),
        maxLines: 1,
        color: { color: 'cream', alpha: 0.85 },
      },
      {
        type: 'bigNumber',
        x: MX - 8,
        y: by(g, 407, 210),
        width: INNER,
        value: d.code,
        size: by(g, 256, 200),
        letterSpacing: 10,
        color: 'lavender',
      },
      {
        type: 'text',
        x: MX,
        y: by(g, 687, 430),
        width: INNER,
        text: d.name,
        size: fitSize(d.name, INNER, by(g, 80, 68), 44),
        weight: 900,
        lineHeight: 1.3,
        maxLines: 1,
      },
      {
        type: 'text',
        x: MX,
        y: by(g, 800, 525),
        width: INNER,
        text: d.line,
        size: by(g, 34, 30),
        lineHeight: 1.4,
        maxLines: 1,
        color: { color: 'cream', alpha: 0.9 },
      },
      ...axisRows(d, axesTop, step, by(g, 28, 26)),
      ...lines.map((text, i): LayoutNode => ({
        type: 'text',
        x: MX,
        y: linesTop + i * lineStep,
        width: INNER,
        text,
        size: by(g, 34, 30),
        weight: 500,
        maxLines: 1,
      })),
      ...(d.footnote
        ? [
            {
              type: 'text',
              x: MX,
              y: footnoteY,
              width: INNER,
              text: d.footnote,
              size: by(g, 26, 24),
              maxLines: 1,
              color: { color: 'cream', alpha: 0.6 },
            } satisfies LayoutNode,
          ]
        : []),
      {
        type: 'divider',
        x: MX,
        y: g.footY - 34,
        width: INNER,
        color: { color: 'cream', alpha: 0.3 },
      },
      ...footer(g, 'short'),
    ]
    return {
      scrims: [scrimPx(g, axesTop - 30, footnoteY + 60 - (axesTop - 30), 0.65), footerScrim(g)],
      nodes,
    }
  },
})
