import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import {
  AgentAxesKey,
  AgentKey,
  GitKey,
  GitReposKey,
  GitSessionKey,
  LeaksKey,
  MetaKey,
  PayloadKey,
  SemanticKey,
  ShellKey,
} from '@unwrapped/codec'
import { describe, expect, it } from 'vitest'

// Keeps docs/contracts/payload.cddl and packages/codec/src/schema.ts in step: every CDDL
// map rule must declare exactly the integer keys of its TS key constant.
const cddl = readFileSync(join(import.meta.dirname, '../../../docs/contracts/payload.cddl'), 'utf8')

function keysOf(rule: string): number[] {
  const start = cddl.indexOf(`\n${rule} = {`)
  if (start < 0) throw new Error(`rule ${rule} not found`)
  const body = cddl.slice(start, cddl.indexOf('\n}', start))
  return [...body.matchAll(/^\s+\??\s*(\d+):/gm)].map((m) => Number(m[1])).sort((a, b) => a - b)
}
const values = (o: Record<string, number>): number[] => Object.values(o).sort((a, b) => a - b)

describe('payload.cddl matches schema.ts', () => {
  const pairs: [string, Record<string, number>][] = [
    ['payload', PayloadKey],
    ['meta', MetaKey],
    ['git', GitKey],
    ['git-sessions', GitSessionKey],
    ['git-repos', GitReposKey],
    ['agent', AgentKey],
    ['agent-axes', AgentAxesKey],
    ['shell', ShellKey],
    ['semantic', SemanticKey],
    ['leaks', LeaksKey],
  ]
  for (const [rule, keys] of pairs) {
    it(rule, () => {
      expect(keysOf(rule)).toEqual(values(keys))
    })
  }
})
