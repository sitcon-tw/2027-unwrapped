/**
 * User and AI text (verdicts, the web AI's memory, the user's question, server problem details) is
 * untrusted. It is only ever rendered as a React text node (escaped), never as HTML; these
 * helpers also drop control and bidi-override characters and cap the length.
 */

const graphemes = new Intl.Segmenter('zh-Hant-TW', { granularity: 'grapheme' })

/** C0/C1 controls (newlines become spaces) and bidi embedding / override / isolate marks. */
// eslint-disable-next-line no-control-regex -- stripping control characters is the point
const UNSAFE = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f‎‏‪-‮⁦-⁩]/g

/** Number of user-perceived characters. */
export function graphemeCount(text: string): number {
  return Array.from(graphemes.segment(text)).length
}

/** The first `max` graphemes of `text`. */
export function clipGraphemes(text: string, max: number): string {
  let out = ''
  let n = 0
  for (const { segment } of graphemes.segment(text)) {
    if (n++ >= max) break
    out += segment
  }
  return out
}

/** Display-safe text: unsafe marks removed, whitespace collapsed, at most `max` graphemes. */
export function safeText(raw: string, max: number): string {
  const clean = raw.replace(UNSAFE, ' ').replace(/\s+/g, ' ').trim()
  return graphemeCount(clean) > max ? `${clipGraphemes(clean, max - 1)}…` : clean
}
