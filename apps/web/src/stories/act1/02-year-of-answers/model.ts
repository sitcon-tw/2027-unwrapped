import { act1Copy } from '@unwrapped/content/copy/act1'
import type { ViewModel, YearInAnswersVM } from '@unwrapped/model'

import { fill, formatNumber, momentVars } from '@/stories/common'
import { countUpDuration, ease } from '@/styles/motion'

/** Storyboard 1.2 timeline (ms). */
export const T12 = { hero: 240, clue: 5200 } as const

/** Lit fraction before the count-up: the 15% left from 1.1's close-up. */
export const LIT_FROM = 0.15

export function yearValue(vm: ViewModel): YearInAnswersVM | null {
  const section = vm['year-in-answers']
  return section.ok && section.value.commits >= 1 ? section.value : null
}

/** Lines changed; null when not shown (GitHub-only). */
export function linesChanged(y: YearInAnswersVM): number | null {
  if (y.source !== 'git' || y.linesAdded === null || y.linesDeleted === null) return null
  return y.linesAdded + y.linesDeleted
}

export function year42Text(y: YearInAnswersVM): string | null {
  return y.commit42 ? fill(act1Copy.year42.text, momentVars(y.commit42)) : null
}

/** The commit count-up window, for syncing the particles with it. */
export function commitCountWindow(commits: number): { start: number; end: number } {
  return { start: T12.hero, end: T12.hero + countUpDuration(commits) }
}

/** Ease of the count-up, so particles and digits move on the same curve. */
export const countEase = ease.count

const unitList = new Intl.ListFormat('zh-TW', { type: 'unit', style: 'short' })

export function yearParts(y: YearInAnswersVM): string[] {
  const lines = linesChanged(y)
  return [
    `${formatNumber(y.commits)} ${act1Copy.yearCommitsUnit.text}`,
    ...(y.activeDays !== null && y.source === 'git'
      ? [`${formatNumber(y.activeDays)} ${act1Copy.yearActiveDaysUnit.text}`]
      : []),
    ...(lines !== null ? [`${formatNumber(lines)} ${act1Copy.yearLinesUnit.text}`] : []),
  ]
}

export function yearAnnounce(vm: ViewModel): string {
  const y = yearValue(vm)
  return y ? unitList.format(yearParts(y)) : ''
}
