import { cardsCopy } from '@unwrapped/content/copy/cards'
import type { ViColor } from '@unwrapped/model'

import { defineLayoutTemplate, type LayoutNode } from '@/cards/compositor'

import { readData } from './data'
import { fitSize, formatCount } from './format'
import { backedPill, by, footer, footerScrim, geometry, header, INNER, MX, scrimPx, W } from './frame'

/** A 2026 寫扣體質卡 (git-wrapped bento + spicy Threads badges). Strings resolved by specs.ts. */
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

function bentoTile(
  x: number,
  y: number,
  w: number,
  h: number,
  accent: ViColor,
  radius = 28,
): LayoutNode[] {
  return [
    { type: 'box', x, y, width: w, height: h, radius, fill: { color: 'navy', alpha: 0.88 } },
    {
      type: 'box',
      x,
      y,
      width: w,
      height: h,
      radius,
      fill: { color: accent, alpha: 0.16 },
      stroke: { color: accent, alpha: 0.7 },
      lineWidth: 2,
    },
  ]
}

export const cardATemplate = defineLayoutTemplate<'A'>({
  kind: 'A',
  sizes: ['9x16', '4x5'],
  layout(spec, size) {
    const d = readData<CardAData>(spec)
    const g = geometry(size)
    const nodes: LayoutNode[] = [...header(g, cardsCopy.tagA.text, 'orbit')]

    // Top identity row: "@handle · 2026" on left, tech-age pill on right
    const titleY = g.top
    const titleMaxW = d.techAgePill ? INNER - 340 : INNER
    const titleSize = fitSize(d.title, titleMaxW, by(g, 56, 48), 32)
    nodes.push({
      type: 'text',
      x: MX,
      y: titleY + (by(g, 64, 58) - titleSize * 1.2) / 2,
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
          y: titleY,
          align: 'right',
          text: d.techAgePill,
          size: by(g, 28, 25),
          height: by(g, 62, 54),
          color: 'celestial',
        }),
      )
    }

    // Bento Row 1: COMMITS (+ 12-month mini bars) + STREAK / ACTIVE DAYS
    const row1Y = titleY + by(g, 88, 74)
    const row1H = by(g, 310, 252)
    const gap1 = 20
    const leftW = 516
    const rightW = INNER - leftW - gap1
    const padX = 28
    const padY = by(g, 26, 20)

    const commitsStr = formatCount(d.commits)
    const commitSize = fitSize(commitsStr, leftW - padX * 2, by(g, 102, 84), 48)
    nodes.push(
      ...bentoTile(MX, row1Y, leftW, row1H, 'orbit'),
      {
        type: 'text',
        x: MX + padX,
        y: row1Y + padY,
        width: leftW - padX * 2,
        text: cardsCopy.aCommits.text,
        size: by(g, 24, 22),
        weight: 700,
        letterSpacing: 2,
        maxLines: 1,
        color: 'celestial',
      },
      {
        type: 'bigNumber',
        x: MX + padX,
        y: row1Y + padY + by(g, 36, 30),
        width: leftW - padX * 2,
        value: commitsStr,
        size: commitSize,
        letterSpacing: -2,
        color: 'cream',
      },
    )
    if (d.monthly.length > 0) {
      const barsH = by(g, 84, 68)
      nodes.push({
        type: 'miniBars',
        x: MX + padX,
        y: row1Y + row1H - padY - barsH,
        width: leftW - padX * 2,
        height: barsH,
        values: d.monthly,
        highlight: d.peakMonthIdx >= 0 ? d.peakMonthIdx : undefined,
        color: { color: 'celestial', alpha: 0.4 },
        highlightColor: 'celestial',
        gap: 8,
      })
    }

    // Right tile (Streak or Active Days)
    const rightX = MX + leftW + gap1
    const rightNumSize = fitSize(d.rightValue, rightW - padX * 2 - 44, by(g, 102, 84), 44)
    nodes.push(
      ...bentoTile(rightX, row1Y, rightW, row1H, 'signal'),
      {
        type: 'text',
        x: rightX + padX,
        y: row1Y + padY,
        width: rightW - padX * 2,
        text: d.rightLabel,
        size: by(g, 24, 22),
        weight: 700,
        letterSpacing: 1,
        maxLines: 1,
        color: 'signal',
      },
      {
        type: 'bigNumber',
        x: rightX + padX,
        y: row1Y + padY + by(g, 42, 34),
        width: rightW - padX * 2,
        value: d.rightValue,
        size: rightNumSize,
        letterSpacing: -2,
        color: 'cream',
        unit: d.rightUnit
          ? {
              text: d.rightUnit,
              size: by(g, 34, 28),
              weight: 700,
              color: { color: 'cream', alpha: 0.85 },
              placement: 'after',
            }
          : undefined,
      },
      ...(d.rightSub
        ? [
            {
              type: 'text',
              x: rightX + padX,
              y: row1Y + row1H - padY - by(g, 36, 30),
              width: rightW - padX * 2,
              text: d.rightSub,
              size: by(g, 26, 23),
              weight: 500,
              maxLines: 1,
              color: { color: 'cream', alpha: 0.85 },
            } satisfies LayoutNode,
          ]
        : []),
    )

    // Bento Row 2: 3 compact stat tiles (最爆月份, 最肝星期, 半夜寫的 / 外部 PR)
    const row2Y = row1Y + row1H + by(g, 20, 16)
    const row2H = by(g, 174, 146)
    const gap2 = 18
    const tileCount = Math.min(3, d.row2Labels.length)
    const tileW = (INNER - gap2 * (tileCount - 1)) / Math.max(1, tileCount)
    const row2Accents: readonly ViColor[] = ['lavender', 'celestial', 'orbit']
    for (let i = 0; i < tileCount; i++) {
      const tx = MX + i * (tileW + gap2)
      const accent = row2Accents[i % row2Accents.length]!
      const val = d.row2Values[i] ?? ''
      const vs = fitSize(val, tileW - 44, by(g, 56, 48), 30)
      nodes.push(
        ...bentoTile(tx, row2Y, tileW, row2H, accent, 24),
        {
          type: 'text',
          x: tx + 22,
          y: row2Y + by(g, 22, 18),
          width: tileW - 44,
          text: d.row2Labels[i] ?? '',
          size: by(g, 23, 21),
          weight: 700,
          maxLines: 1,
          color: accent,
        },
        {
          type: 'text',
          x: tx + 22,
          y: row2Y + row2H - by(g, 24, 20) - vs * 1.15,
          width: tileW - 44,
          text: val,
          size: vs,
          weight: 900,
          lineHeight: 1.15,
          maxLines: 1,
          color: 'cream',
        },
      )
    }

    // Languages segmented bar + legend
    const langY = row2Y + row2H + by(g, 28, 22)
    let afterLangY = langY
    if (d.langNames.length > 0) {
      const barY = langY + by(g, 36, 30)
      const barH = by(g, 22, 18)
      const legendY = barY + barH + by(g, 16, 12)
      const legendText = d.langNames
        .slice(0, 4)
        .map((name, i) => `${name} ${d.langShares[i] ?? 0}%`)
        .join('  ·  ')
      nodes.push(
        {
          type: 'text',
          x: MX,
          y: langY,
          width: INNER,
          text: cardsCopy.aLanguagesHeading.text,
          size: by(g, 23, 21),
          weight: 700,
          letterSpacing: 2,
          maxLines: 1,
          color: { color: 'cream', alpha: 0.75 },
        },
        {
          type: 'segmentBar',
          x: MX,
          y: barY,
          width: INNER,
          height: barH,
          segments: d.langShares.slice(0, 5).map((w, i) => ({
            weight: Math.max(1, w),
            color: LANG_COLORS[i % LANG_COLORS.length]!,
          })),
        },
        {
          type: 'text',
          x: MX,
          y: legendY,
          width: INNER,
          text: legendText,
          size: fitSize(legendText, INNER, by(g, 26, 24), 20),
          weight: 500,
          maxLines: 1,
          color: { color: 'cream', alpha: 0.9 },
        },
      )
      afterLangY = legendY + by(g, 48, 40)
    }

    // Spicy bottom status rows (感情狀態 + 證據, 年度手殘王, 開源貢獻 / 技術骨齡)
    const badgeStartY = afterLangY + by(g, 18, 12)
    const badgeH = by(g, 68, 58)
    const badgeGap = by(g, 14, 10)
    const badgeCount = Math.min(3, d.badgeLabels.length)
    for (let i = 0; i < badgeCount; i++) {
      const y = badgeStartY + i * (badgeH + badgeGap)
      const accent = (d.badgeColors[i] ?? 'orbit') as ViColor
      const label = d.badgeLabels[i] ?? ''
      const value = d.badgeValues[i] ?? ''
      const labelW = 190
      const valX = MX + 24 + labelW + 12
      const valW = INNER - 48 - labelW - 12
      const valSize = fitSize(value, valW, by(g, 30, 26), 21)
      nodes.push(
        {
          type: 'box',
          x: MX,
          y,
          width: INNER,
          height: badgeH,
          radius: 18,
          fill: { color: 'navy', alpha: 0.9 },
          stroke: { color: accent, alpha: 0.75 },
          lineWidth: 2,
        },
        {
          type: 'text',
          x: MX + 24,
          y: y + (badgeH - by(g, 26, 23) * 1.25) / 2,
          width: labelW,
          text: label,
          size: by(g, 26, 23),
          weight: 700,
          maxLines: 1,
          color: accent,
        },
        {
          type: 'text',
          x: valX,
          y: y + (badgeH - valSize * 1.25) / 2,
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

    const contentEnd =
      badgeCount > 0 ? badgeStartY + badgeCount * (badgeH + badgeGap) : afterLangY + 20
    nodes.push(...footer(g, 'short'))
    return {
      scrims: [scrimPx(g, g.top - 30, contentEnd - g.top + 50, 0.55), footerScrim(g)],
      nodes,
    }
  },
})
