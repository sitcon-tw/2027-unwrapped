import { act2Copy } from '@unwrapped/content/copy/act2'
import type { DateRange } from '@unwrapped/model'

import { fill, pad2 } from '@/stories/common'

/** Pieces of an aria-live announcement, read in order (no punctuation of our own). */
export function spoken(...parts: (string | null | undefined)[]): string {
  return parts.filter((p): p is string => typeof p === 'string' && p.length > 0).join(' ')
}

/** "11/05" from an ISO date. */
export function monthDay(date: string): string {
  const [, month = '1', day = '1'] = date.split('-')
  return `${pad2(Number(month))}/${pad2(Number(day))}`
}

/** "資料期間 11/05–12/05" (storyboard 2.1: agent history is not the whole year). */
export function rangeText(range: DateRange | null): string | null {
  if (!range) return null
  return fill(act2Copy.lineupRange.text, { from: monthDay(range.from), to: monthDay(range.to) })
}
