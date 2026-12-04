import { act3Copy } from '@unwrapped/content/copy/act3'
import { cardsCopy } from '@unwrapped/content/copy/cards'

import { defineLayoutTemplate, type LayoutNode } from '@/cards/compositor'

import { readData } from './data'
import { estimateEm, fitSize, formatCount } from './format'
import { by, footer, footerScrim, geometry, header, INNER, MX, scrimPx, W } from './frame'

/** C Agent 評語卡, the main card (storyboard K-C, CONCEPT.jpg C). Strings resolved by specs.ts. */
export interface CardCData {
  /** 'agent': a verdict; 'own-question': no agent, the user's question; 'quiz': quiz only. */
  mode: 'agent' | 'own-question' | 'quiz'
  tag: string
  /** Z1 above the black hole; null on the quiz edition (no number). */
  kicker: string | null
  /** Black-hole number: questions, or commits without an agent; null on the quiz edition. */
  number: number | null
  unit: string | null
  /** Three whys: [why %, 你確定嗎 count, overrides]; empty without agent data. */
  whys: number[]
  /** "來自 Claude Code 的評價" or "我想帶來的問題". */
  title: string
  /** Verdict or the user's own question. Untrusted text: drawn as text only, never parsed. */
  text: string | null
  /** Campaign URL with `utm_content=card-c`, for the QR. */
  url: string
}

/** Largest size whose estimated wrap fits `lines` lines of `width`. */
function quoteSize(text: string, width: number, lines: number, sizes: readonly number[]): number {
  const em = estimateEm(text)
  for (const s of sizes) if (Math.ceil((em * s) / width) <= lines) return s
  return sizes[sizes.length - 1]!
}

export const cardCTemplate = defineLayoutTemplate<'C'>({
  kind: 'C',
  sizes: ['9x16', '4x5'],
  layout(spec, size) {
    const d = readData<CardCData>(spec)
    const g = geometry(size)
    const nodes: LayoutNode[] = [...header(g, d.tag, 'signal')]
    const scrims = []

    if (d.kicker) {
      nodes.push({
        type: 'text',
        x: MX,
        y: by(g, 300, 140),
        width: INNER,
        text: d.kicker,
        size: by(g, 36, 32),
        maxLines: 1,
        align: 'center',
        color: { color: 'cream', alpha: 0.9 },
      })
      scrims.push(scrimPx(g, by(g, 280, 126), 90, 0.35, 220, 640))
    }
    if (d.number !== null) {
      const text = formatCount(d.number)
      const max = by(g, 112, 96)
      // Fits inside the black hole (radius >= 0.3 of the half short side, ~320 px across).
      const s = fitSize(text, 330, max, 56)
      nodes.push({
        type: 'bigNumber',
        x: MX,
        y: by(g, 452, 330) + (max - s) * 0.6,
        width: INNER,
        value: text,
        size: s,
        align: 'center',
        letterSpacing: -2,
        unit: d.unit ? { text: d.unit, size: by(g, 32, 28), weight: 500 } : undefined,
      })
    }

    const hasWhys = d.whys.length === 3
    if (hasWhys) {
      const [pct, doubt, override] = d.whys as [number, number, number]
      nodes.push({
        type: 'statRow',
        x: 40,
        y: by(g, 918, 620),
        width: W - 80,
        valueSize: by(g, 66, 58),
        labelSize: by(g, 27, 25),
        items: [
          { value: `${pct}%`, label: act3Copy.whyAskLabel.text, color: 'signal' },
          {
            value: formatCount(doubt),
            unit: act3Copy.timesUnit.text,
            label: act3Copy.whyDoubtLabel.text,
          },
          {
            value: formatCount(override),
            unit: act3Copy.timesUnit.text,
            label: act3Copy.whyOverrideLabel.text,
          },
        ],
      })
    }

    // Title, quote and invite: their block ends above the divider whatever the text length.
    const blockTop = hasWhys
      ? by(g, 1150, 778)
      : d.number !== null
        ? by(g, 960, 690)
        : by(g, 760, 520)
    const quoteTop = blockTop + by(g, 62, 54)
    const inviteTop = by(g, 1400, 1100)
    const budget = inviteTop - 20 - quoteTop
    const quote = d.text ? fill(d.text) : ''
    const sizes = d.mode === 'agent' ? [54, 48, 42, 36, 32] : [60, 54, 48, 42, 36, 32, 28]
    const lineHeight = 1.5
    let qs = sizes[sizes.length - 1]!
    for (const s of sizes) {
      const lines = Math.floor(budget / (s * lineHeight))
      if (lines >= 1 && quoteSize(quote, INNER, lines, [s]) === s) {
        qs = s
        break
      }
    }
    const maxLines = Math.max(1, Math.floor(budget / (qs * lineHeight)))
    const usedLines = Math.min(maxLines, Math.max(1, Math.ceil((estimateEm(quote) * qs) / INNER)))
    // Centre the quote in its budget so short verdicts sit close to the title, like CONCEPT.
    const quoteY = quoteTop + Math.max(0, (budget - usedLines * qs * lineHeight) / 2) * 0.5

    nodes.push(
      {
        type: 'text',
        x: MX,
        y: blockTop,
        width: INNER,
        text: d.title,
        size: by(g, 30, 28),
        weight: 700,
        letterSpacing: 2,
        maxLines: 1,
        align: 'center',
        color: 'signal',
      },
      ...(quote
        ? [
            {
              type: 'text',
              x: MX,
              y: quoteY,
              width: INNER,
              text: quote,
              size: qs,
              weight: 900,
              lineHeight,
              maxLines,
              clauseBreak: 0.4,
              align: 'center',
            } satisfies LayoutNode,
          ]
        : []),
      {
        type: 'text',
        x: MX,
        y: inviteTop,
        width: INNER,
        text: cardsCopy.cInvite.text,
        size: by(g, 32, 30),
        weight: 700,
        letterSpacing: 2,
        maxLines: 1,
        align: 'center',
        color: 'signal',
      },
      { type: 'divider', x: MX, y: g.footY - 34, width: INNER },
      ...footer(g, 'full', d.url),
    )
    scrims.push(scrimPx(g, blockTop - 40, inviteTop + 90 - (blockTop - 40), 0.6), footerScrim(g))
    if (hasWhys) scrims.push(scrimPx(g, by(g, 880, 590), 160, 0.45))
    return { scrims, nodes }
  },
})

/** The verdict or question in 「」 (act3.verdictQuote). */
function fill(text: string): string {
  // A function replacement: `$&` and friends in untrusted text stay literal.
  return act3Copy.verdictQuote.text.replace('{verdict}', () => text)
}
