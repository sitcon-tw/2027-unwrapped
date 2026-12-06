import { act1Copy } from '@unwrapped/content/copy/act1'
import { type TechAgeVM, type TechCulprit, UNWRAPPED_YEAR, type ViewModel } from '@unwrapped/model'

import { fill } from '@/stories/common'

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

/** "你寫的 C" for a language, "你用的 make" for a command. */
const owned = (c: TechCulprit, name = c.name) =>
  fill(c.kind === 'language' ? act1Copy.techWrote.text : act1Copy.techUsed.text, { name })

/**
 * Where the two oldest things come from: "你寫的 C 和你用的 make 都來自 1970 年代" when they share
 * a decade, else each with its own year.
 */
export function originText(t: TechAgeVM): string {
  const [a, b] = t.culprits
  const decade = (y: number) => Math.floor(y / 10) * 10
  if (decade(a.born) !== decade(b.born))
    return fill(act1Copy.techFromYears.text, {
      a: owned(a),
      yearA: a.born,
      b: owned(b),
      yearB: b.born,
    })
  const who =
    a.kind === b.kind
      ? owned(a, fill(act1Copy.techAnd.text, { a: a.name, b: b.name }))
      : fill(act1Copy.techBoth.text, { a: owned(a), b: owned(b) })
  return fill(act1Copy.techFromDecade.text, { who, decade: decade(a.born) })
}

export function techAgeAnnounce(vm: ViewModel): string {
  const t = techAgeValue(vm)
  if (!t) return ''
  return `${act1Copy.techAgeLabel.text} ${t.birthYear}${act1Copy.techAgeUnit.text}. ${originText(t)}`
}
