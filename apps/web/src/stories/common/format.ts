/**
 * Copy interpolation and number / date formatting for stories (zh-TW).
 * Copy text comes from packages/content/copy; this only fills `{slots}`.
 */
import type { LocalMoment, Permille } from '@unwrapped/model'

const integer = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 0 })
const twoDigits = new Intl.NumberFormat('zh-TW', { minimumIntegerDigits: 2, useGrouping: false })

/** Replace `{name}` slots in a copy string. Unknown slots stay as they are. */
export function fill(text: string, vars: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (slot, name: string) => {
    const value = vars[name]
    return value === undefined ? slot : String(value)
  })
}

/** Integer with zh-TW thousands separators (same as CountUp's default). */
export function formatNumber(n: number): string {
  return integer.format(Math.trunc(n))
}

/** Two-digit field, e.g. 1 → "01". */
export function pad2(n: number): string {
  return twoDigits.format(n)
}

/** Local wall-clock time "HH:MM" of a moment. */
export function clockTime(m: Pick<LocalMoment, 'hour' | 'minute'>): string {
  return `${pad2(m.hour)}:${pad2(m.minute)}`
}

/** `{month}`, `{day}`, `{time}` slots of a moment, in the time zone it was recorded in. */
export function momentVars(m: LocalMoment): { month: number; day: number; time: string } {
  const [, month = '1', day = '1'] = m.date.split('-')
  return { month: Number(month), day: Number(day), time: clockTime(m) }
}

/** Permille → whole percent, for display. */
export function percent(share: Permille): number {
  return Math.round(share / 10)
}
