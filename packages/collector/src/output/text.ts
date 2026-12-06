// Terminal text helpers: CJK-aware widths, so zh-TW labels line up in columns.

/** Wide (two-column) code points: CJK, Hangul, fullwidth forms. */
function isWide(cp: number): boolean {
  return (
    (cp >= 0x1100 && cp <= 0x115f) ||
    (cp >= 0x2e80 && cp <= 0xa4cf) ||
    (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xfe30 && cp <= 0xfe4f) ||
    (cp >= 0xff00 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6)
  )
}

/** Columns a string takes in a terminal (ANSI colour codes count as zero). */
export function displayWidth(s: string): number {
  let w = 0
  // eslint-disable-next-line no-control-regex -- stripping ANSI escapes is the point
  for (const ch of s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '')) w += isWide(ch.codePointAt(0)!) ? 2 : 1
  return w
}

export function padDisplay(s: string, width: number): string {
  return s + ' '.repeat(Math.max(0, width - displayWidth(s)))
}

export function centre(s: string, width: number): string {
  return ' '.repeat(Math.max(0, Math.floor((width - displayWidth(s)) / 2))) + s
}
