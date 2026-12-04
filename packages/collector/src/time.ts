// Local-time helpers. Every record carries its own UTC offset (minutes); local calendar
// fields are computed by shifting the epoch by that offset and reading UTC fields.

export interface LocalTime {
  year: number
  /** 1..12 */
  month: number
  /** 1..31 */
  date: number
  /** 0..23 */
  hour: number
  minute: number
  /** 0 = Monday .. 6 = Sunday */
  weekday: number
  /** Days since 1970-01-01 of the local calendar date. */
  day: number
}

export function localTime(epoch: number, offset: number): LocalTime {
  const shifted = epoch + offset * 60
  const d = new Date(shifted * 1000)
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    date: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    weekday: (d.getUTCDay() + 6) % 7,
    day: Math.floor(shifted / 86400),
  }
}

/** UTC offset in minutes of this machine's time zone at an instant (honours process.env.TZ). */
export function machineOffset(epoch: number): number {
  const o = -new Date(epoch * 1000).getTimezoneOffset()
  return o === 0 ? 0 : o
}

/** Offset in minutes from an ISO 8601 string ("+08:00", "-0530", "Z"); undefined if absent. */
export function isoOffset(iso: string): number | undefined {
  const m = /(?:([+-])(\d{2}):?(\d{2})|Z)$/.exec(iso)
  if (!m) return undefined
  if (!m[1]) return 0
  const v = Number(m[2]) * 60 + Number(m[3])
  return m[1] === '-' ? -v : v
}

/** Epoch seconds from an ISO string or epoch milliseconds; undefined when unparsable. */
export function toEpoch(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.floor(value > 1e11 ? value / 1000 : value)
  }
  if (typeof value === 'string') {
    const ms = Date.parse(value)
    return Number.isNaN(ms) ? undefined : Math.floor(ms / 1000)
  }
  return undefined
}

/** ISO week number (1..53) of a local calendar day. */
export function isoWeek(day: number): { year: number; week: number } {
  const d = new Date(day * 86400000)
  const weekday = (d.getUTCDay() + 6) % 7
  const thursday = new Date(d.getTime() + (3 - weekday) * 86400000)
  const year = thursday.getUTCFullYear()
  const jan1 = Date.UTC(year, 0, 1)
  return { year, week: Math.floor((thursday.getTime() - jan1) / 86400000 / 7) + 1 }
}

/** Index 0..52 into the weekly array for a day of `year`. Days in a neighbouring ISO year clamp. */
export function weekIndex(day: number, year: number): number {
  const w = isoWeek(day)
  if (w.year < year) return 0
  if (w.year > year) return 52
  return Math.min(w.week, 53) - 1
}

/** Local calendar day as YYYY-MM-DD. */
export function dayString(day: number): string {
  return new Date(day * 86400000).toISOString().slice(0, 10)
}

/** First day (days since epoch) of a calendar year. */
export function yearStartDay(year: number): number {
  return Math.floor(Date.UTC(year, 0, 1) / 86400000)
}
