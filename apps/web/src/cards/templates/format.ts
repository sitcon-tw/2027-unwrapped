import type { DateRange } from '@unwrapped/model'

/** Fills `{name}` placeholders; unknown names stay as they are. */
export function fill(text: string, vars: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m))
}

const nf = new Intl.NumberFormat('en-US')

/** 1337 -> "1,337". */
export function formatCount(n: number): string {
  return nf.format(Math.round(n))
}

/** Permille -> whole percent, e.g. 480 -> 48. */
export function percent(permille: number): number {
  return Math.round(Math.min(1000, Math.max(0, permille)) / 10)
}

/** "2026-11-05" -> "11/05". */
export function monthDay(iso: string): string {
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(iso)
  return m ? `${m[1]}/${m[2]}` : iso
}

export function rangeParts(r: DateRange): { from: string; to: string } {
  return { from: monthDay(r.from), to: monthDay(r.to) }
}

// ---------------------------------------------------------------------------
// Fitting text in a fixed box. Layouts are pure (no canvas to measure with), so
// sizes come from a conservative advance-width estimate per grapheme of Noto
// Sans TC Black; the compositor still truncates with an ellipsis if a line
// ends up longer.

const segmenter = new Intl.Segmenter('zh-Hant-TW', { granularity: 'grapheme' })

/** Estimated advance of one grapheme, in em. */
function advance(g: string): number {
  if (/^[⺀-￯]/u.test(g)) return 1
  if (/^[0-9]$/.test(g)) return 0.64
  if (/^[A-Z%@#&WM]$/.test(g)) return 0.74
  if (/^[a-z]$/.test(g)) return 0.58
  if (g === ' ') return 0.26
  if (/^[.,:;'·•|]$/.test(g)) return 0.34
  return 0.62
}

/** Estimated width in em of `text` with `spacing` extra px per grapheme at `size`. */
export function estimateEm(text: string): number {
  let em = 0
  for (const { segment } of segmenter.segment(text)) em += advance(segment)
  return em
}

/** Largest size <= max (and >= min) at which `text` fits `width` on one line. */
export function fitSize(text: string, width: number, max: number, min = max / 3): number {
  const em = estimateEm(text)
  if (em <= 0) return max
  return Math.max(min, Math.min(max, Math.floor(width / em)))
}

/** Grapheme count, for choosing a smaller size for long untrusted text. */
export function graphemes(text: string): number {
  return Array.from(segmenter.segment(text)).length
}
