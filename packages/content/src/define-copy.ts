/** One copy entry: the text shown and its maximum length in graphemes. */
export interface CopyEntry {
  readonly text: string
  readonly max: number
}

export type CopyDeck = Readonly<Record<string, CopyEntry>>

/** Declares a copy deck. Identity at runtime; keeps keys and literal types. */
export function defineCopy<const T extends CopyDeck>(deck: T): T {
  return deck
}

// Made on first use: every copy deck imports this module, and constructing a Segmenter loads
// ICU's break data (about 66 ms of the web app's boot under a 4x CPU slowdown, P3), while the
// app itself never measures copy.
let segmenter: Intl.Segmenter | null = null

/** Length as a reader perceives it: one per grapheme cluster. */
export function graphemeLength(text: string): number {
  segmenter ??= new Intl.Segmenter('zh-Hant-TW', { granularity: 'grapheme' })
  return Array.from(segmenter.segment(text)).length
}
