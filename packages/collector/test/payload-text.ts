// The only text a payload may carry (D3-3): the collector version, typo strings from the
// dictionary-generated vocabulary (paired with the id they were generated from), and the
// semantic verdicts (agent-written, checked by B5), and the two masked message quotes (agent
// firstText, semantic angerQuote) which may hold no path, URL, email or secret. Every other
// string, in particular any command name outside commands.json, is a violation.

import type { Payload } from '@unwrapped/codec/node'

import { TYPO_VOCABULARY } from '../src/shell/typo'

const TYPO_TEXT = /^\/3\/2\/(\d+)\/0$/
const QUOTES = new Set(['/2/19', '/4/9/1'])

/** The payload without the two quote fields (they may legitimately carry typed words). */
export function withoutQuotes(payload: Payload): Payload {
  const p = structuredClone(payload) as unknown as Record<
    string,
    Record<string, unknown> | undefined
  >
  delete p['2']?.['19']
  const anger = p['4']?.['9'] as unknown[] | undefined
  if (anger) delete p['4']!['9']
  return p as unknown as Payload
}

/** Disallowed strings in a decoded payload, as `path: value`. Empty means clean. */
export function freeTextViolations(payload: Payload): string[] {
  const bad: string[] = []
  const typos = payload[3]?.[2] ?? []
  const walk = (v: unknown, path: string) => {
    if (typeof v === 'string') {
      if (path === '/0/0' || path.startsWith('/4/5/')) return
      if (QUOTES.has(path)) {
        if (/https?:|www\.|@|[\w.-]\/[\w.-]|sk-|ghp_|AKIA/.test(v)) bad.push(`${path}: ${v}`)
        return
      }
      const m = TYPO_TEXT.exec(path)
      if (m && TYPO_VOCABULARY.get(v) === typos[Number(m[1])]?.[1]) return
      bad.push(`${path}: ${v}`)
    } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}/${i}`))
    else if (v && typeof v === 'object')
      for (const [k, x] of Object.entries(v)) walk(x, `${path}/${k}`)
  }
  walk(payload, '')
  return bad
}
