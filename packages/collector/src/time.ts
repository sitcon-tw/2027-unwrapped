// Local-time helpers. Every record carries its own UTC offset (minutes); local calendar
// fields are computed by shifting the epoch by that offset and reading UTC fields.

export { isoWeek, localTime, weekIndex, type LocalTime } from '@unwrapped/codec/node'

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

/** Local calendar day as YYYY-MM-DD. */
export function dayString(day: number): string {
  return new Date(day * 86400000).toISOString().slice(0, 10)
}

/** First day (days since epoch) of a calendar year. */
export function yearStartDay(year: number): number {
  return Math.floor(Date.UTC(year, 0, 1) / 86400000)
}
