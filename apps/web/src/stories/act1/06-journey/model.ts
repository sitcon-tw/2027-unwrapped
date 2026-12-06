import { act1Copy } from '@unwrapped/content/copy/act1'
import {
  type AnswerJourneysVM,
  type IsoDate,
  type RepoJourneyVM,
  UNWRAPPED_YEAR,
  type ViewModel,
} from '@unwrapped/model'

import { fill } from '@/stories/common'

/** Storyboard 1.6 timeline (ms). */
export const T16 = {
  label: 120,
  months: 240,
  /** First track starts drawing; each next one 600ms later. */
  track: 480,
  trackGap: 600,
  /** pathLength draw of one track. */
  draw: 900,
  /** Peak dot after its track is drawn. */
  peakAfter: 200,
  /** Streak after the peak. */
  streakAfter: 300,
} as const

/** Shorter streaks are not marked (storyboard 1.6). */
export const MIN_STREAK = 3

export function journeyValue(vm: ViewModel): AnswerJourneysVM | null {
  const section = vm['answer-journeys']
  return section.ok && section.value.repos.length >= 1 ? section.value : null
}

/** At most three tracks, descending by commits (the VM's order). */
export const journeyRepos = (j: AnswerJourneysVM) => j.repos.slice(0, 3)

/**
 * On screen every repo shows its name, private or not (only the user sees the page); one that
 * nothing could name (local git only) reads act1.unnamedRepo. Share frames use `sharedRepoName`.
 */
export const repoName = (r: RepoJourneyVM) => r.name ?? act1Copy.unnamedRepo.text

const DAY_MS = 86_400_000
const yearStart = Date.UTC(UNWRAPPED_YEAR, 0, 1)
const yearDays = (Date.UTC(UNWRAPPED_YEAR + 1, 0, 1) - yearStart) / DAY_MS

/** Position of a date on the year axis, 0 (Jan 1 start) .. 1 (Dec 31 end), clamped. */
export function yearFraction(date: IsoDate, endOfDay = false): number {
  const [y = UNWRAPPED_YEAR, m = 1, d = 1] = date.split('-').map(Number)
  const day = (Date.UTC(y, m - 1, d) - yearStart) / DAY_MS + (endOfDay ? 1 : 0)
  return Math.min(1, Math.max(0, day / yearDays))
}

/** The middle of a month (1..12) on the year axis. */
export function monthCenter(month: number): number {
  const from = yearFraction(`${UNWRAPPED_YEAR}-${String(month).padStart(2, '0')}-01`)
  const to =
    month >= 12 ? 1 : yearFraction(`${UNWRAPPED_YEAR}-${String(month + 1).padStart(2, '0')}-01`)
  return (from + to) / 2
}

export interface TrackTimes {
  draw: number
  peak: number
  streak: number
}

export function trackTimes(i: number): TrackTimes {
  const draw = T16.track + i * T16.trackGap
  const peak = draw + T16.draw + T16.peakAfter
  return { draw, peak, streak: peak + T16.streakAfter }
}

const startText = (date: IsoDate) => {
  const [, month = '1', day = '1'] = date.split('-')
  return fill(act1Copy.dateOnly.text, { month: Number(month), day: Number(day) })
}

export function streakText(r: RepoJourneyVM): string | null {
  return r.longestStreak >= MIN_STREAK
    ? fill(act1Copy.journeyStreak.text, { days: r.longestStreak })
    : null
}

export function repoAnnounce(r: RepoJourneyVM): string {
  return fill(act1Copy.journeyAnnounce.text, {
    repo: repoName(r),
    start: startText(r.firstDay),
    peak: r.hottestMonth,
    days: r.longestStreak,
  })
}

export function journeyAnnounce(vm: ViewModel): string {
  const j = journeyValue(vm)
  if (!j) return ''
  return [act1Copy.journeyLabel.text, ...journeyRepos(j).map(repoAnnounce)].join('. ')
}
