import { cardsCopy } from '@unwrapped/content/copy/cards'
import type { ViColor } from '@unwrapped/model'

import { defineLayoutTemplate, type LayoutNode } from '@/cards/compositor'

import { readData } from './data'
import { fill, fitSize, formatCount } from './format'
import {
  backedPill,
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

/** A 2026 寫扣體質卡 (commit hero, months, stats, languages, spicy lines). Strings resolved by specs.ts. */
export interface CardAData {
  /** "@handle · 2026" or "MY 2026". */
  title: string
  /** e.g. "技術骨齡 1991 年生"; null when tech-age is unavailable. */
  techAgePill: string | null
  commits: number
  /** Twelve monthly totals for the mini bar chart; empty when unavailable. */
  monthly: number[]
  /** 0..11 peak month index; -1 when none. */
  peakMonthIdx: number
  /** Top-right tile label ("最長連衝" or "活躍天數"). */
  rightLabel: string
  /** Top-right tile value (e.g. "104"). */
  rightValue: string
  /** Top-right tile unit (e.g. "天"). */
  rightUnit: string
  /** Top-right tile subtitle (e.g. "活躍 218 天"). */
  rightSub: string
  /** Row 2: three mini bento tiles: [label0, val0, label1, val1, label2, val2]. */
  row2Labels: string[]
  row2Values: string[]
  /** Languages (up to 5): parallel arrays for plain JSON CardSpec.data. */
  langNames: string[]
  langShares: number[]
  /** Spicy bottom status rows (up to 3): parallel arrays of [label, value, color]. */
  badgeLabels: string[]
  badgeValues: string[]
  badgeColors: string[]
}

const LANG_COLORS: readonly ViColor[] = ['orbit', 'signal', 'lavender', 'celestial', 'cream']

/** "12 月" -> value "12", unit "月"; "週五" and "28%" stay whole. */
function splitUnit(text: string): { value: string; unit?: string } {
  const m = /^([\d,.]+)\s+(\S+)$/.exec(text)
  return m ? { value: m[1]!, unit: m[2]! } : { value: text }
}

/**
 * Same language as B, C and the story frames: one hero (commits) on the universe, plain
 * type and thin rules, no boxed tiles. Top to bottom: name + tech-age pill, the commit
 * count with its twelve months under it, a stat row, languages, then the spicy lines.
 */
export const cardATemplate = defineLayoutTemplate<'A'>({
  kind: 'A',
  sizes: ['9x16', '4x5'],
  layout(spec, size) {
    const d = readData<CardAData>(spec)
    const g = geometry(size)
    const nodes: LayoutNode[] = [...header(g, cardsCopy.tagA.text, 'orbit')]
    const faint = { color: 'cream', alpha: 0.6 } as const
    const rule = { color: 'cream', alpha: 0.18 } as const

    // Kicker row: "@handle · 2026" on the left, tech-age pill on the right.
    const pillH = by(g, 58, 52)
    const titleMaxW = d.techAgePill ? INNER - 360 : INNER
    const titleSize = fitSize(d.title, titleMaxW, by(g, 40, 36), 26)
    nodes.push({
      type: 'text',
      x: MX,
      y: g.top + (pillH - titleSize * 1.25) / 2,
      width: titleMaxW,
      text: d.title,
      size: titleSize,
      weight: 900,
      maxLines: 1,
      color: 'cream',
    })
    if (d.techAgePill) {
      nodes.push(
        ...backedPill({
          x: W - MX,
          y: g.top,
          align: 'right',
          text: d.techAgePill,
          size: by(g, 26, 24),
          height: pillH,
          color: 'celestial',
        }),
      )
    }

    // Hero: the commit count, unit on the baseline (as in the story frames).
    const heroY = g.top + by(g, 96, 76)
    const commitsStr = formatCount(d.commits)
    const unitSize = by(g, 40, 34)
    const heroSize = fitSize(commitsStr, INNER - unitSize * 6, by(g, 200, 156), 80)
    nodes.push({
      type: 'bigNumber',
      x: MX - 6,
      y: heroY,
      width: INNER,
      value: commitsStr,
      size: heroSize,
      letterSpacing: -4,
      color: 'orbit',
      unit: {
        text: cardsCopy.aCommits.text,
        size: unitSize,
        weight: 900,
        color: 'cream',
        placement: 'after',
      },
    })
    let y = heroY + heroSize * 1.02

    // Twelve months, peak lit, with the first and last month under the ends.
    if (d.monthly.length > 0) {
      y += by(g, 44, 26)
      const barsH = by(g, 120, 84)
      const capSize = by(g, 24, 22)
      nodes.push({
        type: 'miniBars',
        x: MX,
        y,
        width: INNER,
        height: barsH,
        values: d.monthly,
        highlight: d.peakMonthIdx >= 0 ? d.peakMonthIdx : undefined,
        color: { color: 'orbit', alpha: 0.35 },
        highlightColor: 'orbit',
        gap: 10,
        radius: 6,
      })
      y += barsH + by(g, 12, 8)
      const cap = (text: string, align: 'left' | 'right'): LayoutNode => ({
        type: 'text',
        x: MX,
        y,
        width: INNER,
        text,
        size: capSize,
        weight: 500,
        maxLines: 1,
        align,
        color: faint,
      })
      nodes.push(
        cap(fill(cardsCopy.aMonthVal.text, { month: 1 }), 'left'),
        cap(fill(cardsCopy.aMonthVal.text, { month: 12 }), 'right'),
      )
      y += capSize * 1.3
    }

    // Stat row: streak (or active days) plus the compact stats, centred columns like C.
    const stats = [
      { value: d.rightValue, unit: d.rightUnit || undefined, label: d.rightLabel },
      ...d.row2Labels
        .slice(0, 3)
        .map((label, i) => ({ ...splitUnit(d.row2Values[i] ?? ''), label })),
    ]
    y += by(g, 60, 32)
    const statW = W - 80
    const colW = statW / stats.length - 20
    const valueSize = Math.min(
      ...stats.map((s) =>
        fitSize(`${s.value}${s.unit ? ` ${s.unit}` : ''}`, colW, by(g, 72, 58), 32),
      ),
    )
    const statLabel = by(g, 26, 23)
    nodes.push({
      type: 'statRow',
      x: 40,
      y,
      width: statW,
      valueSize,
      labelSize: statLabel,
      items: stats.map((s, i) => ({ ...s, color: i === 0 ? 'orbit' : 'cream' })),
    })
    y += valueSize * 0.86 + statLabel * 0.6 + statLabel * 1.3
    if (d.rightSub) {
      y += by(g, 14, 8)
      nodes.push({
        type: 'text',
        x: MX,
        y,
        width: INNER,
        text: d.rightSub,
        size: statLabel,
        weight: 500,
        maxLines: 1,
        align: 'center',
        color: faint,
      })
      y += statLabel * 1.3
    }

    // Languages: heading, segmented bar, legend.
    if (d.langNames.length > 0) {
      y += by(g, 64, 32)
      const headSize = by(g, 23, 21)
      const barH = by(g, 16, 14)
      const legendText = d.langNames
        .slice(0, 4)
        .map((name, i) => `${name} ${d.langShares[i] ?? 0}%`)
        .join('  ·  ')
      nodes.push(
        {
          type: 'text',
          x: MX,
          y,
          width: INNER,
          text: cardsCopy.aLanguagesHeading.text,
          size: headSize,
          weight: 700,
          letterSpacing: 2,
          maxLines: 1,
          color: faint,
        },
        {
          type: 'segmentBar',
          x: MX,
          y: y + headSize * 1.3 + by(g, 12, 10),
          width: INNER,
          height: barH,
          segments: d.langShares.slice(0, 5).map((w, i) => ({
            weight: Math.max(1, w),
            color: LANG_COLORS[i % LANG_COLORS.length]!,
          })),
        },
      )
      y += headSize * 1.3 + by(g, 12, 10) + barH + by(g, 14, 10)
      const legendSize = fitSize(legendText, INNER, by(g, 26, 24), 20)
      nodes.push({
        type: 'text',
        x: MX,
        y,
        width: INNER,
        text: legendText,
        size: legendSize,
        weight: 500,
        maxLines: 1,
        color: { color: 'cream', alpha: 0.9 },
      })
      y += legendSize * 1.3
    }

    // Spicy lines (感情狀態, 年度手殘王, 開源貢獻 / 技術骨齡): label left, value right, ruled.
    const badgeCount = Math.min(3, d.badgeLabels.length)
    if (badgeCount > 0) y += by(g, 44, 22)
    const badgeTop = y
    const rowH = by(g, 72, 60)
    const labelSize = by(g, 26, 23)
    const labelW = 190
    const valW = INNER - labelW - 16
    for (let i = 0; i < badgeCount; i++) {
      const top = y + i * rowH
      const accent = (d.badgeColors[i] ?? 'orbit') as ViColor
      const value = d.badgeValues[i] ?? ''
      const valSize = fitSize(value, valW, by(g, 30, 27), 21)
      nodes.push(
        { type: 'divider', x: MX, y: top, width: INNER, color: rule },
        {
          type: 'text',
          x: MX,
          y: top + (rowH - labelSize * 1.25) / 2,
          width: labelW,
          text: d.badgeLabels[i] ?? '',
          size: labelSize,
          weight: 700,
          maxLines: 1,
          color: accent,
        },
        {
          type: 'text',
          x: W - MX - valW,
          y: top + (rowH - valSize * 1.25) / 2,
          width: valW,
          text: value,
          size: valSize,
          weight: 700,
          maxLines: 1,
          align: 'right',
          color: 'cream',
        },
      )
    }
    const contentEnd = y + badgeCount * rowH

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
        scrimPx(g, g.top - 30, contentEnd - g.top + 50, 0.6),
        ...(badgeCount > 0 ? [scrimPx(g, badgeTop - 30, contentEnd - badgeTop + 60, 0.8)] : []),
        footerScrim(g),
      ],
      nodes,
    }
  },
})
