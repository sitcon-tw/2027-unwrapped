// CSP hashes for the inline <script>s of a built index.html (used by prepare.mjs).
//
// The app's CSP has `script-src 'self'`: an inline script runs only if its hash is listed. The
// home shell (apps/web/src/routes/index/shell.tsx) puts two inline scripts into index.html at
// build time, so the hashes are computed from the built file, never kept by hand.

import { createHash } from 'node:crypto'

/** Script types the browser does not execute: data blocks, which the CSP does not govern. */
const DATA_TYPE =
  /^(?:application\/(?:ld\+)?json|text\/(?:plain|template|html)|application\/x-[\w.+-]+)$/i

/** Value of attribute `name` in the text of a start tag (case-insensitive); null when absent. */
function attribute(tag, name) {
  const m = new RegExp(
    `\\s${name}(?:\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+)))?(?=[\\s/>])`,
    'i',
  ).exec(tag)
  if (!m) return null
  return m[1] ?? m[2] ?? m[3] ?? ''
}

/**
 * The 'sha256-…' CSP source of every inline script that runs (no `src`, not a data block), in
 * document order, without duplicates. The hash is over the script text as the browser sees it:
 * the HTML parser turns CRLF and lone CR into LF before the script exists.
 *
 * Throws when an inline script cannot be hashed: a `<script` that never closes, or a start tag
 * that never ends. Better a failed build than a page whose script the CSP silently blocks.
 */
export function inlineScriptSources(html) {
  const sources = []
  const start = /<script(?=[\s/>])/gi
  let m
  while ((m = start.exec(html))) {
    const open = m.index
    const tagEnd = html.indexOf('>', open)
    if (tagEnd < 0) throw new Error(`index.html: <script at offset ${open} has no closing ">"`)
    const tag = html.slice(open, tagEnd + 1)
    const close = /<\/script(?=[\s/>])/i.exec(html.slice(tagEnd + 1))
    if (!close) throw new Error(`index.html: <script at offset ${open} is never closed`)
    const text = html.slice(tagEnd + 1, tagEnd + 1 + close.index)
    start.lastIndex = tagEnd + 1 + close.index
    if (attribute(tag, 'src') !== null) continue
    const type = attribute(tag, 'type')
    if (type !== null && DATA_TYPE.test(type.trim())) continue
    const normalized = text.replace(/\r\n?/g, '\n')
    sources.push(`'sha256-${createHash('sha256').update(normalized, 'utf8').digest('base64')}'`)
  }
  return [...new Set(sources)]
}
