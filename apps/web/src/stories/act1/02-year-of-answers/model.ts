import { act1Copy } from '@unwrapped/content/copy/act1'
import type { MonthGuessVM, ViewModel, YearInAnswersVM } from '@unwrapped/model'

import { fill, formatNumber, momentVars } from '@/stories/common'
import { stagger } from '@/styles/motion'

/** 1.2b timeline (ms): label, bars January to December, trend, totals, the 42 clue. */
export const T12 = { label: 120, bars: 360, trend: 3200, totals: 4200, clue: 5600 } as const

export function yearValue(vm: ViewModel): YearInAnswersVM | null {
  const section = vm['year-in-answers']
  return section.ok && section.value.commits >= 1 ? section.value : null
}

/** When bar `i` (0 = January) starts growing. */
export const barAt = (i: number) => T12.bars + i * stagger.item

/** Bar height relative to the peak month, 0..1. */
export function barScale(curve: MonthGuessVM, i: number): number {
  const peak = Math.max(...curve.months)
  return peak > 0 ? (curve.months[i] ?? 0) / peak : 0
}

/** Lines changed; null when not shown (GitHub-only). */
export function linesChanged(y: YearInAnswersVM): number | null {
  if (y.source !== 'git' || y.linesAdded === null || y.linesDeleted === null) return null
  return y.linesAdded + y.linesDeleted
}

export function year42Text(y: YearInAnswersVM): string | null {
  return y.commit42 ? fill(act1Copy.year42.text, momentVars(y.commit42)) : null
}

/** The sentence that names the year's shape. */
export function trendText(y: YearInAnswersVM): string | null {
  if (!y.curve || !y.trend) return null
  if (y.trend === 'falling') return act1Copy.trendFalling.text
  if (y.trend === 'steady') return act1Copy.trendSteady.text
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
  const first = sum(y.curve.months.slice(0, 6))
  const ratio = first > 0 ? Math.round((sum(y.curve.months.slice(6)) / first) * 10) / 10 : null
  return ratio === null ? act1Copy.trendSteady.text : fill(act1Copy.trendRising.text, { ratio })
}

/** The quiet line of totals under the chart (commits matter less than the shape). */
export function totalsText(y: YearInAnswersVM): string {
  if (y.activeDays === null || y.source !== 'git')
    return `${formatNumber(y.commits)} ${act1Copy.yearCommitsUnit.text}`
  const lines = linesChanged(y)
  const base = fill(act1Copy.yearTotals.text, {
    commits: formatNumber(y.commits),
    days: formatNumber(y.activeDays),
  })
  return lines === null ? base : `${base}・${formatNumber(lines)} ${act1Copy.yearLinesUnit.text}`
}

export function yearAnnounce(vm: ViewModel): string {
  const y = yearValue(vm)
  if (!y) return ''
  return [act1Copy.curveLabel.text, trendText(y), totalsText(y)].filter(Boolean).join('. ')
}
