import { act1Copy } from '@unwrapped/content/copy/act1'
import { type TimeMachineVM, UNWRAPPED_YEAR, type ViewModel } from '@unwrapped/model'

/** Storyboard 1.9 timeline (ms). */
export const T19 = {
  label: 120,
  year: 360,
  line: 2000,
  lineDraw: 1200,
  reposLabel: 3600,
  repos: 3900,
} as const

/** Year rows under the line: the most recent ones. */
export const MAX_YEAR_ROWS = 6

/** The latest years' top repos, oldest first (they read down like the line runs right). */
export function yearRows(t: TimeMachineVM): TimeMachineVM['topRepos'] {
  return t.topRepos.slice(-MAX_YEAR_ROWS)
}

/** A row's repo: "owner/name" shows as "name" (the owner is almost always you). */
export const repoShort = (name: string) => name.slice(name.indexOf('/') + 1)

/** The count runs from this year back to the first repo's year. */
export const COUNT_FROM = UNWRAPPED_YEAR

/** No GitHub, or the first repo is from this year: no page (the VM says so). */
export function timeMachineValue(vm: ViewModel): TimeMachineVM | null {
  const section = vm['time-machine']
  return section.ok && section.value.firstRepoYear < UNWRAPPED_YEAR ? section.value : null
}

/** Sparkline points in a `w`×`h` box (y down), one per year, scaled to the busiest year. */
export function sparkPoints(
  byYear: TimeMachineVM['byYear'],
  w: number,
  h: number,
): { x: number; y: number }[] {
  const most = Math.max(1, ...byYear.map((p) => p.total))
  const n = byYear.length
  return byYear.map((p, i) => ({
    x: n === 1 ? w / 2 : (i / (n - 1)) * w,
    y: h - (Math.max(0, p.total) / most) * h,
  }))
}

export function sparkPath(points: readonly { x: number; y: number }[]): string {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('')
}

export function timeMachineAnnounce(vm: ViewModel): string {
  const t = timeMachineValue(vm)
  if (!t) return ''
  const rows = yearRows(t).map((r) => `${r.year} ${repoShort(r.name)}`)
  return [
    `${act1Copy.timeMachineLabel.text} ${t.firstRepoYear}`,
    ...(rows.length ? [act1Copy.timeMachineYears.text, ...rows] : []),
  ].join('. ')
}
