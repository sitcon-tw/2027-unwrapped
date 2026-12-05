/**
 * Break points after CJK punctuation, for headlines set with word-break: keep-all.
 *
 * keep-all keeps a CJK phrase together (no 「要 / 用哪個」), but WebKit then also refuses to
 * break after full-width punctuation, so 「agent，第一句話通常是……」 becomes one unbreakable run
 * that overflows on an iPhone. Headline renders a `<wbr>` at each point returned here: a break
 * opportunity in every engine that adds no character, so textContent, accessible names and
 * text queries stay exactly the copy text.
 *
 * A point sits after 、。，：；？！ or a closing 」』）, never at the end and never between two
 * marks, so a pair such as ？」 stays on one line. Written as escapes: no CJK literal in source.
 */
const MARKS = '\\u3001\\u3002\\uff0c\\uff1a\\uff1b\\uff1f\\uff01\\u300d\\u300f\\uff09'
const BREAK_AFTER = new RegExp(`[${MARKS}](?=[^${MARKS}])`, 'gu')

/** `text` cut after each break point; joining the parts gives `text` back. */
export function phraseParts(text: string): string[] {
  const parts: string[] = []
  let from = 0
  for (const m of text.matchAll(BREAK_AFTER)) {
    const end = m.index + m[0].length
    parts.push(text.slice(from, end))
    from = end
  }
  parts.push(text.slice(from))
  return parts
}
