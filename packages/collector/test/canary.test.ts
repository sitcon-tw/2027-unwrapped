// Privacy canaries: fake secrets, paths, repo names and message text are planted all over the
// fixture home (transcripts, forbidden fields, history, codex, shell, commit messages, file and
// directory names). None may appear in the string or anywhere in the decoded payload.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { decodeSync } from '@unwrapped/codec/node'
import { beforeAll, describe, expect, it } from 'vitest'

import { runFixture, type FixtureRun } from './run-fixture'

const CANARIES = [
  // secrets
  'sk-ant-api03-CANARYSECRET',
  'CANARYSECRET',
  'ghp_CANARY',
  // paths and user names
  '/home/canary-user',
  'secret-project-canary',
  'secret-canary-project',
  'canary-user',
  'deploy-canary-repo',
  'hidden-repo',
  'rooted-repo',
  // repo names and owners
  'canary-repo-zebra',
  'canary-owner',
  'clone-of-zebra',
  // message text
  'CANARY_MESSAGE_PURPLE_ELEPHANT',
  'PURPLE_ELEPHANT',
  'CANARY_SUBAGENT_PROMPT',
  // forbidden fields
  'CANARY_FORBIDDEN',
  // emails
  'dev@canary.test',
  'canary.test',
]

/** Canaries that only sit in fields the collector must never read. */
const FORBIDDEN_ONLY = [
  'CANARY_FORBIDDEN_TOOLRESULT',
  'CANARY_FORBIDDEN_LASTPROMPT',
  'CANARY_FORBIDDEN_TITLE',
  'CANARY_FORBIDDEN_ATTACHMENT',
  'CANARY_FORBIDDEN_HISTORY',
  'CANARY_FORBIDDEN_CODEX_CONTEXT',
  'CANARY_FORBIDDEN_CODEX_OUTPUT',
  'CANARY_SUBAGENT_PROMPT',
]

let run: FixtureRun
let decodedJson: string
let fileText: string

beforeAll(async () => {
  run = await runFixture()
  if (!run.result.ok) throw new Error(run.result.issues.join('; '))
  const d = decodeSync(run.result.framed)
  if (!d.ok) throw new Error(d.error.kind)
  decodedJson = JSON.stringify(d.payload)
  fileText = readFileSync(join(run.home, '.sitcon-unwrapped', 'sc42.txt'), 'utf8')
})

function variants(c: string): string[] {
  return [c, c.toLowerCase(), c.toUpperCase()]
}

describe('canaries never leave the machine', () => {
  it.each(CANARIES)('%s is not in the string, sc42.txt or the decoded payload', (c) => {
    if (!run.result.ok) throw new Error()
    for (const v of variants(c)) {
      expect(run.result.framed).not.toContain(v)
      expect(fileText).not.toContain(v)
      expect(decodedJson.toLowerCase()).not.toContain(v.toLowerCase())
    }
  })

  it('every string in the payload is a version or a plain command name', () => {
    const strings: string[] = []
    const walk = (v: unknown) => {
      if (typeof v === 'string') strings.push(v)
      else if (Array.isArray(v)) v.forEach(walk)
      else if (v && typeof v === 'object') Object.values(v).forEach(walk)
    }
    walk(JSON.parse(decodedJson))
    for (const s of strings) expect(s).toMatch(/^[A-Za-z0-9][A-Za-z0-9._+-]{0,23}$/)
  })

  it('forbidden fields and subagent prompts never reach the in-memory message list', () => {
    // runCollect keeps no handle to ctx.shared; check what the collect step saved instead.
    const saved = JSON.stringify(run.collected.state)
    for (const c of FORBIDDEN_ONLY) expect(saved).not.toContain(c)
  })
})
