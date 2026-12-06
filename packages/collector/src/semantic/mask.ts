// Masking for semantic task items. Order: code blocks, pasted logs, secrets (leak rules), then
// URLs, emails, paths and repo names; finally truncation to ~300 graphemes.

import { redactSecrets } from '../leaks/rules'

export const CODE = '⟦code⟧'
export const LOG = '⟦log⟧'
export const SECRET = '⟦secret⟧'
export const PATH = '⟦path⟧'

/** Item length limit in graphemes. */
export const MAX_GRAPHEMES = 300

const segmenter = new Intl.Segmenter('und', { granularity: 'grapheme' })

export function graphemeList(text: string): string[] {
  return Array.from(segmenter.segment(text), (s) => s.segment)
}

export function truncate(text: string, max = MAX_GRAPHEMES): string {
  const g = graphemeList(text)
  return g.length <= max ? text : g.slice(0, max - 1).join('') + '…'
}

/** Fenced blocks (``` or ~~~), unterminated fences run to the end. */
const FENCE = /(```|~~~)[^\n]*\n?[\s\S]*?(?:\1|$)/g
/** Inline code longer than 40 characters. */
const LONG_INLINE = /`[^`\n]{40,}`/g
/** Inline code spans that contain a path or a long token are masked as code too. */
const INLINE = /`[^`\n]+`/g

const LOG_LINE =
  /^\s*(?:at\s+\S+.*\(|at\s+\S+:\d+|File "[^"]+", line \d+|Traceback \(most recent|\[?(?:ERROR|WARN(?:ING)?|INFO|DEBUG|TRACE|FATAL)\]?[\s:]|npm (?:ERR|WARN)!|error(?:\[E\d+\])?:|warning:|\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}|\d{2}:\d{2}:\d{2}[.,]\d+|[A-Z][a-zA-Z]+(?:Error|Exception)\b|panicked at|\s+\^+\s*$|\s*\|\s+\^|-->\s+\S+:\d+|Caused by:|\$ \S+|>\s+\S+@\S+ )/
const CODE_LINE =
  /^\s*(?:(?:import|export|from|const|let|var|function|def|class|return|if|for|while|fn|pub|use|package|func|#include|SELECT|INSERT|UPDATE)\b.*|.*[;{}]\s*$|\s{4,}\S.*|<\/?[a-zA-Z][\w-]*(?:\s[^>]*)?>.*)/

const hasCjk = (s: string) => /[぀-ヿ㐀-鿿가-힯]/.test(s)

/** Replace runs of log-like or code-like lines (2+ lines, or 1 line in a multi-line paste). */
function maskLineRuns(text: string): string {
  const lines = text.split('\n')
  if (lines.length < 2) {
    const only = lines[0] ?? ''
    if (!hasCjk(only) && LOG_LINE.test(only) && only.length > 60) return LOG
    return text
  }
  const kind = lines.map((l): 'log' | 'code' | 'text' | 'blank' => {
    if (l.trim() === '') return 'blank'
    if (hasCjk(l)) return 'text'
    if (LOG_LINE.test(l)) return 'log'
    if (CODE_LINE.test(l)) return 'code'
    return 'text'
  })
  const out: string[] = []
  let i = 0
  while (i < lines.length) {
    const k = kind[i]
    if (k === 'log' || k === 'code') {
      let j = i
      let logs = 0
      let codes = 0
      while (j < lines.length) {
        const kj = kind[j]
        if (kj === 'log') logs++
        else if (kj === 'code') codes++
        else if (kj !== 'blank') {
          // plain non-CJK lines inside a log/code run belong to it (stack frames, messages)
          if (hasCjk(lines[j] ?? '')) break
          if (logs + codes === 0) break
        }
        j++
      }
      // trim trailing blanks back out
      while (j > i && kind[j - 1] === 'blank') j--
      if (logs + codes >= 2 || (logs + codes >= 1 && j - i >= 2)) {
        out.push(logs >= codes ? LOG : CODE)
        i = j
        continue
      }
    }
    out.push(lines[i] ?? '')
    i++
  }
  return out.join('\n')
}

const URL_RE = /\b(?:https?|ftp|ssh|git|file|wss?):\/\/[^\s<>"'`）)]+|\bwww\.[^\s<>"'`]+/gi
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g
const PATH_RE =
  /(?<![\w/])(?:~|\.{1,2})?\/[\w.@+-]+(?:\/[\w.@+-]+)+\/?|(?<![\w/])(?:~|\.{1,2})\/[\w.@+-]*|\b[A-Za-z]:\\(?:[^\s\\]+\\?)+|\b(?:[\w.@+-]+\/)+[\w.@+-]+\.[A-Za-z0-9]{1,8}\b|\b[\w-]+\.(?:ts|tsx|js|jsx|mjs|cjs|py|rs|go|java|kt|swift|c|h|cpp|hpp|cs|rb|php|json|ya?ml|toml|md|sh|css|scss|html|vue|svelte|sql|lua|dart|zig|env|lock|txt|cfg|ini|conf|xml|gradle)\b/g

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Build a matcher for repo names (each >= 4 characters), compared case-insensitively. */
export function repoMatcher(names: Iterable<string>): RegExp | undefined {
  const parts = new Set<string>()
  for (const n of names) {
    for (const p of [n, ...n.split('/')]) if (p.length >= 4) parts.add(p.toLowerCase())
  }
  if (parts.size === 0) return undefined
  const list = [...parts].sort((a, b) => b.length - a.length).map(escapeRe)
  return new RegExp(`(?<![\\w-])(?:${list.join('|')})(?![\\w-])`, 'gi')
}

/** Collapse repeated placeholders and whitespace. */
function tidy(text: string): string {
  return text
    .replace(/(⟦(code|log|secret|path)⟧)(\s*\1)+/g, '$1')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Mask one user message for a task file. */
export function maskMessage(raw: string, repos?: RegExp): string {
  let t = raw.replace(/\r\n?/g, '\n')
  t = t.replace(FENCE, `\n${CODE}\n`)
  t = t.replace(LONG_INLINE, CODE)
  t = maskLineRuns(t)
  t = redactSecrets(t, SECRET)
  t = t.replace(URL_RE, PATH)
  t = t.replace(EMAIL, SECRET)
  t = t.replace(INLINE, (m) => (/[/\\]|[A-Za-z0-9_-]{24,}/.test(m) ? CODE : m))
  t = t.replace(PATH_RE, PATH)
  if (repos) t = t.replace(repos, PATH)
  // long opaque tokens that no rule caught (hashes, ids, keys)
  t = t.replace(/(?<![\w⟦])[A-Za-z0-9+/_=-]{32,}(?![\w⟧])/g, (m) =>
    /[0-9]/.test(m) && /[A-Za-z]/.test(m) ? SECRET : m,
  )
  return truncate(tidy(t))
}

/** Graphemes of a quote that enters the payload (codec LIMITS.quoteGraphemes). */
export const QUOTE_GRAPHEMES = 60

/**
 * Mask one message for display in a story (agent firstText, semantic angerQuote): the same
 * masking as task items, on one line, cut to QUOTE_GRAPHEMES. Undefined when nothing readable
 * is left (empty, or only placeholders).
 */
export function quoteMessage(raw: string, repos?: RegExp): string | undefined {
  const masked = maskMessage(raw, repos).replace(/\s+/g, ' ').trim()
  if (!masked.replace(/⟦(code|log|secret|path)⟧/g, '').trim()) return undefined
  return truncate(masked, QUOTE_GRAPHEMES)
}
