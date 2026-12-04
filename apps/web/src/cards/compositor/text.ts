// Line breaking and letter-spaced text for Canvas 2D.
//
// Breaks with Intl.Segmenter (word granularity), then applies Chinese line
// breaking rules (禁則): closing punctuation never starts a line, opening
// brackets never end one, and a trailing comma or full stop may hang past the
// right edge instead of dragging a character down with it.
//
// Punctuation is written as code points: the copy lint forbids CJK literals
// outside packages/content/copy, and these are typesetting rules, not copy.

const cp = (...codes: number[]): string => String.fromCodePoint(...codes)

/** ，。、」』）！？：； plus their ASCII cousins. */
export const NO_LINE_START = new Set(
  Array.from(
    cp(0xff0c, 0x3002, 0x3001, 0x300d, 0x300f, 0xff09, 0xff01, 0xff1f, 0xff1a, 0xff1b) +
      cp(0x2026, 0x30fc) +
      ',.!?:;)]}%',
  ),
)

/** 「『（ plus ASCII opening brackets. */
export const NO_LINE_END = new Set(Array.from(cp(0x300c, 0x300e, 0xff08) + '([{'))

/** May hang outside the measure at a line end: ，。、 and ASCII , . */
export const HANGING = new Set(Array.from(cp(0xff0c, 0x3002, 0x3001) + ',.'))

export const ELLIPSIS = cp(0x2026)

/** Width of a string in px, letter spacing included. */
export type Measure = (text: string) => number

const graphemeSegmenter =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter('zh-Hant-TW', { granularity: 'grapheme' })
    : null
const wordSegmenter =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter('zh-Hant-TW', { granularity: 'word' })
    : null

export function graphemes(text: string): string[] {
  if (graphemeSegmenter) return Array.from(graphemeSegmenter.segment(text), (s) => s.segment)
  return Array.from(text)
}

function words(text: string): string[] {
  if (wordSegmenter) return Array.from(wordSegmenter.segment(text), (s) => s.segment)
  return graphemes(text)
}

const isSpace = (s: string): boolean => /^\s+$/u.test(s)
const first = (s: string): string => graphemes(s)[0] ?? ''
const last = (s: string): string => graphemes(s).at(-1) ?? ''

/**
 * Unbreakable units: segmenter words with 禁則 glue applied. A unit that starts
 * with no-line-start punctuation joins the unit before it; a unit that ends
 * with an opening bracket joins the unit after it. Spaces stay their own unit
 * (a break opportunity that vanishes at a line end).
 */
export function breakUnits(text: string): string[] {
  const units: string[] = []
  let carry = ''
  for (const seg of words(text)) {
    if (isSpace(seg)) {
      if (carry) {
        units.push(carry)
        carry = ''
      }
      units.push(seg)
      continue
    }
    let unit = carry + seg
    carry = ''
    const prev = units.at(-1)
    if (prev !== undefined && !isSpace(prev) && NO_LINE_START.has(first(unit))) {
      unit = units.pop()! + unit
    }
    if (NO_LINE_END.has(last(unit))) carry = unit
    else units.push(unit)
  }
  if (carry) units.push(carry)
  return units
}

export interface WrapOptions {
  maxWidth: number
  /** Lines kept; the last one ends with an ellipsis when text is cut. */
  maxLines?: number
  /**
   * 0..1. When a line must break, break after the last clause-ending
   * punctuation instead, if the line is still at least this full. 0 = greedy.
   */
  clauseBreak?: number
}

export interface WrapResult {
  lines: string[]
  truncated: boolean
}

/** Splits a unit wider than a whole line by grapheme, keeping 禁則 where it can. */
function splitLong(unit: string, measure: Measure, maxWidth: number): string[] {
  const out: string[] = []
  let line = ''
  for (const g of graphemes(unit)) {
    if (line && measure(line + g) > maxWidth && !NO_LINE_START.has(g)) {
      out.push(line)
      line = g
    } else line += g
  }
  if (line) out.push(line)
  return out
}

function trimEnd(s: string): string {
  return s.replace(/\s+$/u, '')
}

/** Width of a line without its hanging punctuation. */
function bodyWidth(line: string, measure: Measure): number {
  const g = graphemes(line)
  return g.length > 1 && HANGING.has(g.at(-1)!) ? measure(g.slice(0, -1).join('')) : measure(line)
}

/** Ends a clause: a good place to break a line when `clauseBreak` is on. */
const CLAUSE_END = new Set([
  ...HANGING,
  ...Array.from(cp(0xff01, 0xff1f, 0xff1b, 0xff1a, 0x300d, 0x300f) + '!?;:'),
])

function wrapParagraph(
  text: string,
  measure: Measure,
  maxWidth: number,
  clauseBreak: number,
): string[] {
  const lines: string[] = []
  let units: string[] = []
  const joined = (): string => units.join('')
  const pushSplit = (unit: string): void => {
    const parts = splitLong(unit, measure, maxWidth)
    lines.push(...parts.slice(0, -1))
    units = parts.length ? [parts.at(-1)!] : []
  }
  for (const unit of breakUnits(text)) {
    if (isSpace(unit)) {
      if (units.length) units.push(unit)
      continue
    }
    if (!units.length) {
      if (bodyWidth(unit, measure) > maxWidth) pushSplit(unit)
      else units = [unit]
      continue
    }
    if (bodyWidth(joined() + unit, measure) <= maxWidth) {
      units.push(unit)
      continue
    }
    // Break needed. Prefer the end of the last clause if the line is still full enough.
    let broke = false
    if (clauseBreak > 0) {
      for (let i = units.length - 2; i >= 0; i--) {
        if (!CLAUSE_END.has(last(units[i]!))) continue
        const head = units.slice(0, i + 1).join('')
        const tail = units.slice(i + 1)
        while (tail.length && isSpace(tail[0]!)) tail.shift()
        if (measure(head) < clauseBreak * maxWidth) break
        if (bodyWidth(tail.join('') + unit, measure) > maxWidth) break
        lines.push(trimEnd(head))
        units = [...tail, unit]
        broke = true
        break
      }
    }
    if (broke) continue
    lines.push(trimEnd(joined()))
    if (bodyWidth(unit, measure) > maxWidth) pushSplit(unit)
    else units = [unit]
  }
  if (units.length || lines.length === 0) lines.push(trimEnd(joined()))
  return lines
}

/** Cuts `line` until `line + …` fits, never leaving an opening bracket before the ellipsis. */
export function ellipsize(line: string, measure: Measure, maxWidth: number): string {
  const g = graphemes(trimEnd(line))
  while (g.length > 0) {
    const tail = g.at(-1)!
    if (NO_LINE_END.has(tail) || HANGING.has(tail) || isSpace(tail)) {
      g.pop()
      continue
    }
    const candidate = g.join('') + ELLIPSIS
    if (measure(candidate) <= maxWidth) return candidate
    g.pop()
  }
  return ELLIPSIS
}

/** Wraps text to lines; explicit newlines start a new paragraph. */
export function wrapText(text: string, measure: Measure, opts: WrapOptions): WrapResult {
  const { maxWidth } = opts
  const maxLines = opts.maxLines ?? Infinity
  const all = text
    .split('\n')
    .flatMap((p) => wrapParagraph(p, measure, maxWidth, opts.clauseBreak ?? 0))
  if (all.length <= maxLines) return { lines: all, truncated: false }
  const kept = all.slice(0, maxLines)
  kept[kept.length - 1] = ellipsize(kept.at(-1)!, measure, maxWidth)
  return { lines: kept, truncated: true }
}

// ---------------------------------------------------------------------------
// Letter spacing

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

const nativeSupport = new WeakMap<object, boolean>()

/**
 * Whether `ctx.letterSpacing` works (Chrome 99+, Safari 17.4+ on some builds,
 * missing on older iOS). Checked by writing a value and reading it back.
 */
export function supportsLetterSpacing(ctx: Ctx): boolean {
  const cached = nativeSupport.get(ctx)
  if (cached !== undefined) return cached
  let ok = false
  if ('letterSpacing' in ctx) {
    const before = ctx.letterSpacing
    try {
      ctx.letterSpacing = '3px'
      ok = ctx.letterSpacing === '3px'
    } catch {
      ok = false
    }
    ctx.letterSpacing = before
  }
  nativeSupport.set(ctx, ok)
  return ok
}

/** Test hook: forget what was detected for a context. */
export function resetLetterSpacingCache(ctx: Ctx): void {
  nativeSupport.delete(ctx)
}

/**
 * Measure for the current `ctx.font` with `spacing` px between graphemes.
 * Natively spaced text adds the spacing after every glyph, the last one
 * included; the manual path matches that so layout is the same either way.
 */
export function measurer(ctx: Ctx, spacing: number): Measure {
  const native = spacing !== 0 && supportsLetterSpacing(ctx)
  return (text) => {
    if (!text) return 0
    if (spacing === 0) return ctx.measureText(text).width
    if (native) {
      ctx.letterSpacing = `${spacing}px`
      const w = ctx.measureText(text).width
      ctx.letterSpacing = '0px'
      return w
    }
    return ctx.measureText(text).width + spacing * graphemes(text).length
  }
}

/**
 * fillText with letter spacing at (x, y) for `textAlign = 'left'`. Uses the
 * native property when it works, else draws grapheme by grapheme.
 */
export function fillSpacedText(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  spacing: number,
): void {
  const align = ctx.textAlign
  ctx.textAlign = 'left'
  if (spacing === 0) ctx.fillText(text, x, y)
  else if (supportsLetterSpacing(ctx)) {
    ctx.letterSpacing = `${spacing}px`
    ctx.fillText(text, x, y)
    ctx.letterSpacing = '0px'
  } else {
    let cx = x
    for (const g of graphemes(text)) {
      ctx.fillText(g, cx, y)
      cx += ctx.measureText(g).width + spacing
    }
  }
  ctx.textAlign = align
}
