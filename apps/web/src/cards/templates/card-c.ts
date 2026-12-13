import { act3Copy } from '@unwrapped/content/copy/act3'

import { defineLayoutTemplate, type LayoutNode } from '@/cards/compositor'

import { readData } from './data'
import { fitText, sizeSteps } from './fit'
import { fitSize } from './format'
import { by, footer, footerScrim, geometry, header, INNER, MX, scrimPx, W } from './frame'

/**
 * C AI 真心話卡, the main card (verdict promoted to visual hero + concrete stats + AI-rebellion
 * line), and the Chat card in the same layout (the web AI's verdict, no stats).
 */
export interface CardCData {
  /**
   * 'agent': the agent's verdict; 'chat': the web AI's verdict, from its memory (no stats);
   * 'own-question': neither, the user's question.
   */
  mode: 'agent' | 'chat' | 'own-question'
  tag: string
  /** "{agent} 憋了一年的真心話" or "我想帶來的問題". */
  title: string
  /** Verdict or the user's own question. Untrusted text: drawn as text only, never parsed. */
  text: string | null
  /** Three concrete stat items (parallel arrays for plain JSON): values, units, labels. */
  statValues: string[]
  statUnits: string[]
  statLabels: string[]
  /** Optional one-line AI-rebellion survival quip from thanks/swears. */
  warmthLine: string | null
  /** Chat card: whose memory the verdict comes from, where the stat row would be; else null. */
  note: string | null
  /** Campaign URL with `utm_content=card-c`, for the QR. */
  url: string
}

export const cardCTemplate = defineLayoutTemplate<'C'>({
  kind: 'C',
  sizes: ['9x16', '4x5'],
  layout(spec, size) {
    const d = readData<CardCData>(spec)
    const g = geometry(size)
    const nodes: LayoutNode[] = [...header(g, d.tag, 'signal')]
    const scrims = []

    const hasStats = d.statValues.length > 0
    const titleY = hasStats ? by(g, 340, 175) : by(g, 460, 270)
    const quoteTop = titleY + by(g, 66, 56)
    const statsY = by(g, 990, 680)
    const inviteY = by(g, 1410, 1105)
    const quoteBottom = hasStats ? statsY - by(g, 44, 28) : inviteY - by(g, 60, 40)
    const budget = Math.max(160, quoteBottom - quoteTop)

    const quote = d.text ? fill(d.text) : ''
    const lineHeight = 1.45
    const fit = fitText(quote, {
      sizes: sizeSteps(by(g, 70, 62), by(g, 30, 28)),
      width: INNER,
      height: budget,
      maxLines: 8,
      weight: 900,
      lineHeight,
      clauseBreak: 0.4,
    })
    const usedLines = Math.min(fit.maxLines, fit.lines)
    const quoteY = quoteTop + Math.max(0, (budget - usedLines * fit.size * lineHeight) / 2)

    nodes.push({
      type: 'text',
      x: MX,
      y: titleY,
      width: INNER,
      text: d.title,
      size: fitSize(d.title, INNER, by(g, 34, 30), 24),
      weight: 900,
      letterSpacing: 2,
      maxLines: 1,
      align: 'center',
      color: 'signal',
    })

    if (quote) {
      nodes.push({
        type: 'text',
        x: MX,
        y: quoteY,
        width: INNER,
        text: quote,
        size: fit.size,
        weight: 900,
        lineHeight,
        maxLines: fit.maxLines,
        clauseBreak: 0.4,
        align: 'center',
        color: 'cream',
      })
    }

    // The quote scrim feathers over ~35% of its height, so on its own the
    // title would sit in the near-transparent top edge. A short band of its
    // own keeps the title at full strength.
    const titleH = by(g, 34, 30) * 1.4
    scrims.push(
      scrimPx(g, titleY - 70, titleH + 140, 0.85),
      scrimPx(g, titleY - 40, quoteBottom - titleY + 70, 0.62),
    )

    if (hasStats) {
      const colW = (W - 80) / d.statValues.length - 20
      const valueSize = Math.min(
        ...d.statValues.map((v, i) => {
          const u = d.statUnits[i] ? ` ${d.statUnits[i]}` : ''
          return fitSize(`${v}${u}`, colW, by(g, 64, 56), 28)
        }),
      )
      nodes.push({
        type: 'statRow',
        x: 40,
        y: statsY,
        width: W - 80,
        valueSize,
        labelSize: by(g, 26, 24),
        items: d.statValues.map((value, i) => ({
          value,
          unit: d.statUnits[i] || undefined,
          label: d.statLabels[i] ?? '',
          color: i === 0 ? 'signal' : 'cream',
        })),
      })
      scrims.push(scrimPx(g, statsY - 28, by(g, 165, 145), 0.52))
    }

    if (d.note) {
      nodes.push({
        type: 'text',
        x: MX,
        y: by(g, 1210, 885),
        width: INNER,
        text: d.note,
        size: fitSize(d.note, INNER, by(g, 28, 26), 20),
        weight: 700,
        maxLines: 1,
        align: 'center',
        color: { color: 'cream', alpha: 0.7 },
      })
    }

    if (d.warmthLine) {
      const warmthY = hasStats ? by(g, 1210, 885) : by(g, 1210, 885)
      const warmthH = by(g, 76, 66)
      const ws = fitSize(d.warmthLine, INNER - 48, by(g, 29, 26), 20)
      nodes.push(
        {
          type: 'box',
          x: MX,
          y: warmthY,
          width: INNER,
          height: warmthH,
          radius: 20,
          fill: { color: 'navy', alpha: 0.88 },
          stroke: { color: 'celestial', alpha: 0.65 },
          lineWidth: 2,
        },
        {
          type: 'text',
          x: MX + 24,
          y: warmthY + (warmthH - ws * 1.25) / 2,
          width: INNER - 48,
          text: d.warmthLine,
          size: ws,
          weight: 700,
          maxLines: 1,
          align: 'center',
          color: 'celestial',
        },
      )
    }

    nodes.push(
      { type: 'divider', x: MX, y: g.footY - 34, width: INNER },
      ...footer(g, 'short', spec.utmContent),
    )
    scrims.push(footerScrim(g))
    return { scrims, nodes }
  },
})

/** The verdict or question in 「」 (act3.verdictQuote). */
function fill(text: string): string {
  return act3Copy.verdictQuote.text.replace('{verdict}', () => text)
}
