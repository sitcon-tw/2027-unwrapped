// The only text a payload may carry (D3-3): the collector version, typo strings from the
// dictionary-generated vocabulary (paired with the id they were generated from), and the
// semantic verdicts (agent-written, checked by B5). Every other string, in particular any
// command name outside commands.json, is a violation.

import type { Payload } from '@unwrapped/codec/node'

import { TYPO_VOCABULARY } from '../src/shell/typo'

const TYPO_TEXT = /^\/3\/2\/(\d+)\/0$/

/** Disallowed strings in a decoded payload, as `path: value`. Empty means clean. */
export function freeTextViolations(payload: Payload): string[] {
  const bad: string[] = []
  const typos = payload[3]?.[2] ?? []
  const walk = (v: unknown, path: string) => {
    if (typeof v === 'string') {
      if (path === '/0/0' || path.startsWith('/4/5/')) return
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
