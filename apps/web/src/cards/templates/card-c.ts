import { act3Copy } from '@unwrapped/content/copy/act3'

import { defineLayoutTemplate, type LayoutNode } from '@/cards/compositor'

import { readData } from './data'
import { fitText, sizeSteps } from './fit'
import { fitSize } from './format'
import { by, footer, footerScrim, geometry, header, INNER, MX, scrimPx, W } from './frame'

/** C AI 真心話卡, the main card (verdict promoted to visual hero + concrete stats + AI-rebellion line). */
export interface CardCData {
  /** 'agent': a verdict; 'own-question': no agent, the user's question; 'quiz': quiz only. */
  mode: 'agent' | 'own-question' | 'quiz'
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
  /** Closing invite line ("它給了你 N 個答案。那麼，就由你帶著問題來吧。" or short version). */
  invite: string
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

    scrims.push(scrimPx(g, titleY - 40, quoteBottom - titleY + 70, 0.62))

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

    const inviteSize = fitSize(d.invite, INNER, by(g, 32, 29), 22)
    nodes.push(
      {
        type: 'text',
        x: MX,
        y: inviteY,
        width: INNER,
        text: d.invite,
        size: inviteSize,
        weight: 700,
        letterSpacing: 1,
        maxLines: 1,
        align: 'center',
        color: 'signal',
      },
      { type: 'divider', x: MX, y: g.footY - 34, width: INNER },
      ...footer(g, 'full', d.url),
    )
    scrims.push(scrimPx(g, inviteY - 30, 100, 0.55), footerScrim(g))
    return { scrims, nodes }
  },
})

/** The verdict or question in 「」 (act3.verdictQuote). */
function fill(text: string): string {
  return act3Copy.verdictQuote.text.replace('{verdict}', () => text)
}
