// Wall text never ends on an orphaned line (C7 follow-up, 2026-12-05): a last line of one or
// two letters or digits, such as 樣子？ or 張？, reads badly from the back of a hall. Lines are
// balanced (text-wrap: balance, as Headline in stories/common), and when a short tail remains
// the size steps down one token, like Headline, until it is gone or the smallest size is
// reached. Punctuation does not count towards a line's length: 樣子？ is two.

const graphemes = new Intl.Segmenter('zh-Hant-TW', { granularity: 'grapheme' })
const COUNTED = /[\p{L}\p{N}]/u

/** A last line with this many counted graphemes or fewer is an orphan. */
export const WALL_ORPHAN_MAX = 2

/** Counted graphemes per rendered line, from the browser's own layout. Empty without layout. */
export function wallLineLengths(el: Element): number[] {
  const lines: { top: number; count: number }[] = []
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent ?? ''
    for (const { segment, index } of graphemes.segment(text)) {
      if (/^\s+$/.test(segment)) continue
      const range = document.createRange()
      range.setStart(node, index)
      range.setEnd(node, index + segment.length)
      const rect = range.getBoundingClientRect()
      if (rect.width === 0 && rect.height === 0) continue
      const counted = COUNTED.test(segment) ? 1 : 0
      const line = lines.find((l) => Math.abs(l.top - rect.top) < rect.height / 2)
      if (line) line.count += counted
      else lines.push({ top: rect.top, count: counted })
    }
  }
  return lines.sort((a, b) => a.top - b.top).map((l) => l.count)
}

/** True when the text wraps and its last line holds WALL_ORPHAN_MAX counted graphemes or fewer. */
export function wallOrphan(el: Element): boolean {
  const lines = wallLineLengths(el)
  return lines.length > 1 && (lines.at(-1) ?? 0) <= WALL_ORPHAN_MAX
}

/**
 * Index of the first of `classes` (full static class strings, largest size first) at which `el`
 * has no orphan; the last index when none qualifies. Tries each on the element itself and
 * leaves the winner applied, so the caller can measure at once and render the same class.
 */
export function fitWithoutOrphan(el: HTMLElement, classes: readonly string[]): number {
  let chosen = classes.length - 1
  for (let i = 0; i < classes.length; i++) {
    el.className = classes[i]!
    if (!wallOrphan(el)) {
      chosen = i
      break
    }
  }
  el.className = classes[chosen]!
  return chosen
}

// Each text carries its own navy scrim (padding inside the box, so the scrim always covers it).
// The universe also dims under the hero; it caps dim rects at 4, too few for 12 orbit questions.

/** Hero sizes, largest first, all balanced. */
export const HERO_CLASSES = [
  'mx-auto w-fit max-w-full rounded-2xl bg-navy-veil px-8 py-4 text-center text-5xl font-black text-balance text-cream',
  'mx-auto w-fit max-w-full rounded-2xl bg-navy-veil px-8 py-4 text-center text-4xl font-black text-balance text-cream',
  'mx-auto w-fit max-w-full rounded-2xl bg-navy-veil px-8 py-4 text-center text-3xl font-black text-balance text-cream',
] as const

/** Orbit question sizes, largest first, all balanced. */
export const ORBIT_CLASSES = [
  'mx-auto line-clamp-3 w-fit max-w-full rounded-xl bg-navy-veil px-4 py-2 text-center text-2xl font-bold text-balance text-cream',
  'mx-auto line-clamp-3 w-fit max-w-full rounded-xl bg-navy-veil px-4 py-2 text-center text-xl font-bold text-balance text-cream',
  'mx-auto line-clamp-3 w-fit max-w-full rounded-xl bg-navy-veil px-4 py-2 text-center text-lg font-bold text-balance text-cream',
] as const
