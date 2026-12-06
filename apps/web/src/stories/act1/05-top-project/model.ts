import { act1Copy } from '@unwrapped/content/copy/act1'
import type { TopProjectVM, ViewModel } from '@unwrapped/model'

import { fill, formatNumber } from '@/stories/common'
import { stagger } from '@/styles/motion'

/** 1.5 timeline (ms): label, the name, the share, the two numbers, the since-line. */
export const T15 = { label: 120, name: 360, share: 1600, stats: 2800, since: 4600 } as const

export const statAt = (i: number) => T15.stats + i * stagger.item

export function topProjectValue(vm: ViewModel): TopProjectVM | null {
  const section = vm['top-project']
  return section.ok ? section.value : null
}

/** One repo's fields: the top repo itself or its public stand-in (`publicAlt`). */
export type TopRepo = Omit<TopProjectVM, 'publicAlt'>

export const nameText = (t: TopRepo) => t.name ?? act1Copy.unnamedRepo.text

/** "owner/name" shows as just "name" big, with the owner small above it. */
export function nameParts(t: TopRepo): { owner: string | null; repo: string } {
  if (!t.name) return { owner: null, repo: act1Copy.unnamedRepo.text }
  const slash = t.name.indexOf('/')
  return slash === -1
    ? { owner: null, repo: t.name }
    : { owner: t.name.slice(0, slash), repo: t.name.slice(slash + 1) }
}

export const shareText = (t: TopRepo) => fill(act1Copy.topProjectShare.text, { pct: t.share })

export function sinceText(t: TopRepo): string {
  const [, month, day] = t.firstDay.split('-').map(Number)
  return fill(act1Copy.topProjectSince.text, {
    month: month ?? 0,
    day: day ?? 0,
    hot: t.hottestMonth,
    streak: t.longestStreak,
  })
}

/** The two numbers under the share, each with its unit; missing ones drop out. */
export function stats(t: TopRepo): { value: string; unit: string }[] {
  return [
    ...(t.activeDays !== null
      ? [
          {
            value: fill(act1Copy.topProjectDays.text, { days: formatNumber(t.activeDays) }),
            unit: act1Copy.topProjectDaysUnit.text,
          },
        ]
      : []),
    ...(t.lines !== null
      ? [
          {
            value: fill(act1Copy.topProjectLines.text, { lines: formatNumber(t.lines) }),
            unit: act1Copy.topProjectLinesUnit.text,
          },
        ]
      : []),
  ]
}

export function topProjectAnnounce(vm: ViewModel): string {
  const t = topProjectValue(vm)
  if (!t) return ''
  return [
    act1Copy.topProjectLabel.text,
    nameText(t),
    t.language,
    shareText(t),
    ...stats(t).map((s) => `${s.value}${s.unit}`),
    sinceText(t),
  ]
    .filter(Boolean)
    .join('. ')
}
