// Privacy canaries: fake secrets, paths, repo names and message text are planted all over the
// fixture home (transcripts, forbidden fields, history, codex, shell, commit messages, file and
// directory names). None may appear in the string or anywhere in the decoded payload.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { decodeSync, type Payload } from '@unwrapped/codec/node'
import { beforeAll, describe, expect, it } from 'vitest'

import { freeTextViolations, withoutQuotes } from './payload-text'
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

/**
 * Words the user typed as plain message text. They may appear in the masked quotes (agent
 * firstText, semantic angerQuote) and nowhere else; paths, emails and secrets typed in the same
 * messages are still checked against the whole payload.
 */
const TYPED = ['CANARY_MESSAGE_PURPLE_ELEPHANT', 'PURPLE_ELEPHANT', 'CANARY_FORBIDDEN']

/** Canaries that only sit in fields the collector must never read. */
const FORBIDDEN_ONLY = [
  'CANARY_FORBIDDEN_TOOLRESULT',
  'CANARY_FORBIDDEN_LASTPROMPT',
  'CANARY_FORBIDDEN_TITLE',
  'CANARY_FORBIDDEN_ATTACHMENT',
  'CANARY_FORBIDDEN_CODEX_CONTEXT',
  'CANARY_FORBIDDEN_CODEX_OUTPUT',
  'CANARY_SUBAGENT_PROMPT',
]

let run: FixtureRun
let decodedJson: string
/** The payload without the two masked quotes, which may hold words the user typed. */
let decodedNoQuotes: string
let fileText: string

beforeAll(async () => {
  run = await runFixture()
  if (!run.result.ok) throw new Error(run.result.issues.join('; '))
  const d = decodeSync(run.result.framed)
  if (!d.ok) throw new Error(d.error.kind)
  decodedJson = JSON.stringify(d.payload)
  decodedNoQuotes = JSON.stringify(withoutQuotes(d.payload))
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
      const haystack = TYPED.includes(c) ? decodedNoQuotes : decodedJson
      expect(haystack.toLowerCase()).not.toContain(v.toLowerCase())
    }
  })

  // Custom command names used 3+ times (fixture .zsh_history), including ones that look like an
  // account, a host, an email local part, a repo or an id. Command names are dictionary-only.
  it.each([
    'hermes',
    'dps',
    'CANARYACCT-bk',
    'canary-laptopx',
    'dev-tools',
    'hidden-repo-cli',
    'deadbeefcafe',
    'abcdefab-tool',
  ])('custom command %s is not stored as text', (name) => {
    if (!run.result.ok) throw new Error()
    expect(decodedJson.toLowerCase()).not.toContain(`"${name.toLowerCase()}"`)
    expect(run.result.framed).not.toContain(name)
  })

  it('unknown commands still count in the totals (anonymous other)', () => {
    const shell = (JSON.parse(decodedJson) as Record<string, Record<string, unknown>>)['3']!
    // 39 ordinary commands + 6 custom canaries x 3 uses.
    expect(shell['0']).toBe(57)
    expect(shell['7']).toBe(25)
    const listed = (shell['1'] as [number, number][]).reduce((a, [, n]) => a + n, 0)
    expect(57 - listed).toBeGreaterThanOrEqual(4 + 3 + 18) // hermes, dps, canaries at least
  })

  it('no free text: only the version, vocabulary typos and verdicts are strings', () => {
    expect(freeTextViolations(JSON.parse(decodedJson) as Payload)).toEqual([])
  })

  it('forbidden fields and subagent prompts never reach the in-memory message list', () => {
    // runCollect keeps no handle to ctx.shared; check what the collect step saved instead.
    const saved = JSON.stringify(run.collected.state)
    for (const c of FORBIDDEN_ONLY) expect(saved).not.toContain(c)
  })
})
