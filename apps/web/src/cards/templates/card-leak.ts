import { cardsCopy } from '@unwrapped/content/copy/cards'

import { defineLayoutTemplate, type LayoutNode } from '@/cards/compositor'

import { readData } from './data'
import { fitText, sizeSteps } from './fit'
import { fitSize } from './format'
import {
  by,
  footer,
  footerScrim,
  geometry,
  header,
  INNER,
  MX,
  scrimPx,
  W,
} from './frame'

/** Leak Receipts card: estimated potential blast radius & itemized damage receipt. */
export interface CardLeakData {
  /** First-person headline the big cost number answers (context for a reader with only the card). */
  kicker: string
  /** e.g. "NT$ 390,000" or "NT$ 0". */
  totalCost: string
  /** Summary line of total leaks and sources (or 0-leak message). */
  summary: string
  /** Itemized receipt rows (up to 4, parallel arrays for plain JSON). */
  itemTitles: string[]
  itemDamages: string[]
  itemCosts: string[]
  /** True for the harmless / 0-leak level: accent is Celestial instead of Signal Pink. */
  harmless: boolean
  /** Alt text summary line. */
  alt: string
}

/**
 * Same language as A, B and C: plain type and thin rules on the universe, no boxed tiles.
 * Top to bottom: a first-person headline that carries the context for a reader who only
 * sees this card, the estimated loss as its answer, where the keys came from,
 * then the itemised receipt as ruled rows, the disclaimer and the footer.
 */
export const cardLeakTemplate = defineLayoutTemplate<'LEAK'>({
  kind: 'LEAK',
  sizes: ['9x16', '4x5'],
  layout(spec, size) {
    const d = readData<CardLeakData>(spec)
    const g = geometry(size)
    const accent = d.harmless ? 'celestial' : 'signal'
    const faint = { color: 'cream', alpha: 0.62 } as const
    const rule = { color: 'cream', alpha: 0.18 } as const
    const nodes: LayoutNode[] = [...header(g, cardsCopy.tagLeak.text, accent)]

    // Headline: the question the number answers, up to two lines.
    const headLH = 1.3
    const head = fitText(d.kicker, {
      sizes: sizeSteps(by(g, 60, 50), by(g, 40, 34)),
      width: INNER,
      height: by(g, 60, 50) * headLH * 2,
      maxLines: 2,
      weight: 900,
      lineHeight: headLH,
      clauseBreak: 0.4,
    })
    const headLines = Math.min(head.lines, head.maxLines)
    nodes.push({
      type: 'text',
      x: MX,
      y: g.top,
      width: INNER,
      text: d.kicker,
      size: head.size,
      weight: 900,
      lineHeight: headLH,
      maxLines: head.maxLines,
      clauseBreak: 0.4,
      color: 'cream',
    })
    let y = g.top + headLines * head.size * headLH

    // Hero: the estimated loss.
    y += by(g, 22, 12)
    const costSize = fitSize(d.totalCost, INNER + 20, by(g, 150, 124), 64)
    nodes.push({
      type: 'bigNumber',
      x: MX - 6,
      y,
      width: INNER,
      value: d.totalCost,
      size: costSize,
      letterSpacing: -3,
      color: accent,
    })
    y += costSize * 1.04

    // Where the keys came from.
    y += by(g, 18, 8)
    const summarySize = fitSize(d.summary, INNER, by(g, 30, 26), 20)
    nodes.push({
      type: 'text',
      x: MX,
      y,
      width: INNER,
      text: d.summary,
      size: summarySize,
      weight: 700,
      maxLines: 1,
      color: { color: 'cream', alpha: 0.88 },
    })
    y += summarySize * 1.3
    const heroEnd = y

    // Receipt: a caption row, then one ruled row per key type.
    const rowCount = Math.min(4, d.itemTitles.length)
    let receiptTop = heroEnd
    let contentEnd = heroEnd
    if (rowCount > 0) {
      y += by(g, 72, 48)
      receiptTop = y
      const capSize = by(g, 23, 21)
      const cap = (text: string, align: 'left' | 'right'): LayoutNode => ({
        type: 'text',
        x: MX,
        y,
        width: INNER,
        text,
        size: capSize,
        weight: 700,
        letterSpacing: 2,
        maxLines: 1,
        align,
        color: faint,
      })
      nodes.push(
        cap(cardsCopy.leakReceiptHeading.text, 'left'),
        cap(cardsCopy.leakReceiptCostCol.text, 'right'),
      )
      y += capSize * 1.3 + by(g, 14, 10)

      const rowH = by(g, 124, 92)
      const costColW = 250
      const titleColW = INNER - costColW - 20
      const titleMax = by(g, 34, 29)
      const damageMax = by(g, 25, 22)
      const titleTop = by(g, 22, 15)
      for (let i = 0; i < rowCount; i++) {
        const top = y + i * rowH
        const title = d.itemTitles[i] ?? ''
        const cost = d.itemCosts[i] ?? ''
        const damage = d.itemDamages[i] ?? ''
        const ts = fitSize(title, titleColW, titleMax, 22)
        const cs = fitSize(cost, costColW, titleMax, 22)
        nodes.push(
          { type: 'divider', x: MX, y: top, width: INNER, color: rule },
          {
            type: 'text',
            x: MX,
            y: top + titleTop + (titleMax - ts) * 0.6,
            width: titleColW,
            text: title,
            size: ts,
            weight: 900,
            maxLines: 1,
            color: 'cream',
          },
          {
            type: 'text',
            x: W - MX - costColW,
            y: top + titleTop + (titleMax - cs) * 0.6,
            width: costColW,
            text: cost,
            size: cs,
            weight: 900,
            maxLines: 1,
            align: 'right',
            color: accent,
          },
          {
            type: 'text',
            x: MX,
            y: top + titleTop + titleMax * 1.3 + by(g, 8, 4),
            width: INNER,
            text: damage,
            size: fitSize(damage, INNER, damageMax, 18),
            weight: 500,
            maxLines: 1,
            color: { color: 'cream', alpha: 0.72 },
          },
        )
      }
      contentEnd = y + rowCount * rowH
      nodes.push({ type: 'divider', x: MX, y: contentEnd, width: INNER, color: rule })

      contentEnd += by(g, 22, 14)
      const discSize = by(g, 23, 21)
      nodes.push({
        type: 'text',
        x: MX,
        y: contentEnd,
        width: INNER,
        text: cardsCopy.leakDisclaimer.text,
        size: discSize,
        maxLines: 1,
        color: { color: 'cream', alpha: 0.55 },
      })
      contentEnd += discSize * 1.3
    }

    nodes.push(
      {
        type: 'divider',
        x: MX,
        y: g.footY - 34,
        width: INNER,
        color: { color: 'cream', alpha: 0.3 },
      },
      ...footer(g, 'short', spec.utmContent),
    )
    return {
      scrims: [
        scrimPx(g, g.top - 30, heroEnd - g.top + 60, 0.6),
        ...(rowCount > 0
          ? [scrimPx(g, receiptTop - 30, contentEnd - receiptTop + 50, 0.78)]
          : []),
        footerScrim(g),
      ],
      nodes,
    }
  },
})
