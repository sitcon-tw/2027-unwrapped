// Time helpers for chat exports. Both exports store UTC instants without the zone the person was
// in, so each instant gets this browser's UTC offset at that instant, the way the collector's
// machineOffset does for logs that store UTC.

/** UTC offset in minutes of the browser's time zone at an instant (epoch seconds). */
export function browserOffset(epoch: number): number {
  const o = -Math.round(new Date(epoch * 1000).getTimezoneOffset())
  return o === 0 ? 0 : o
}

/** Epoch seconds from a number of seconds (ChatGPT's float `create_time`) or milliseconds. */
export function numberEpoch(v: unknown): number | undefined {
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return undefined
  return Math.floor(v > 1e11 ? v / 1000 : v)
}

/** Epoch seconds from an ISO 8601 string (Claude.ai's `created_at`); undefined when unparsable. */
export function isoEpoch(v: unknown): number | undefined {
  if (typeof v !== 'string') return undefined
  // Exports write microseconds; Date.parse only promises to read milliseconds.
  const ms = Date.parse(v.replace(/(\.\d{3})\d+/, '$1'))
  return Number.isNaN(ms) ? undefined : Math.floor(ms / 1000)
}
