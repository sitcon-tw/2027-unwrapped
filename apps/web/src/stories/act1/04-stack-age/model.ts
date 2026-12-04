import { act1Copy } from '@unwrapped/content/copy/act1'
import { type TechAgeVM, UNWRAPPED_YEAR, type ViewModel } from '@unwrapped/model'

import { countUpDuration, timing } from '@/styles/motion'

/** Storyboard 1.4 timeline (ms). */
export const T14 = { label: 120, year: 360 } as const

/** Fewer scored tools and languages than this: skip (storyboard 1.4). */
export const MIN_SCORED = 3

export function techAgeValue(vm: ViewModel): TechAgeVM | null {
  const section = vm['tech-age']
  return section.ok && section.value.scored >= MIN_SCORED ? section.value : null
}

/** The count runs from this year down to the birth year. */
export const COUNT_FROM = UNWRAPPED_YEAR

export function yearCountEnds(birthYear: number) {
  const settle = T14.year + countUpDuration(Math.abs(COUNT_FROM - birthYear))
  return { settle, label: settle + timing.labelAfterSettle }
}

export const culpritText = (c: { name: string; born: number }) => `${c.name} ${c.born}`

const and = new Intl.ListFormat('zh-TW', { type: 'conjunction' })

export function techAgeAnnounce(vm: ViewModel): string {
  const t = techAgeValue(vm)
  if (!t) return ''
  return `${act1Copy.techAgeLabel.text} ${t.birthYear}${act1Copy.techAgeUnit.text}. ${
    act1Copy.techAgeCulprits.text
  } ${and.format(t.culprits.map(culpritText))}`
}
