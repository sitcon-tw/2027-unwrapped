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

const segmenter = new Intl.Segmenter('zh-Hant-TW', { granularity: 'grapheme' })

/** Length as a reader perceives it: one per grapheme cluster. */
export function graphemeLength(text: string): number {
  return Array.from(segmenter.segment(text)).length
}
