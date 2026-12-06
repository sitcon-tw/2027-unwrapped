import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
  AgentKey,
  decodeSync,
  GitKey,
  GitReposKey,
  GitSessionKey,
  MetaKey,
  PayloadKey,
  ShellKey,
  type Payload,
} from '@unwrapped/codec/node'
import { beforeAll, describe, expect, it } from 'vitest'

import { commandId, modelId, SOURCE, toolId } from '../src/dicts'
import { repoHash } from '../src/git/repo-hash'
import { FINALIZE_AT, runFixture, type FixtureRun } from './run-fixture'

const EXPECTED = join(import.meta.dirname, 'fixtures', 'expected-payload.json')
/** The fixture stores the version as 0.0.0; the build stamps the package version. */
const FIXTURE_VERSION = '0.0.0'
const PKG_VERSION = (
  JSON.parse(readFileSync(join(import.meta.dirname, '..', 'package.json'), 'utf8')) as {
    version: string
  }
).version

let run: FixtureRun
let payload: Payload

beforeAll(async () => {
  run = await runFixture()
  if (!run.result.ok) throw new Error(`finalize failed: ${run.result.issues.join('; ')}`)
  const decoded = decodeSync(run.result.framed)
  if (!decoded.ok) throw new Error(`decode failed: ${decoded.error.kind}`)
  payload = decoded.payload
})

describe('fixture home e2e', () => {
  it('decodes to exactly the expected payload', () => {
    const actual = JSON.parse(JSON.stringify(payload)) as Record<string, Record<string, unknown>>
    expect(actual[PayloadKey.meta]?.[MetaKey.collector]).toBe(PKG_VERSION)
    actual[PayloadKey.meta]![MetaKey.collector] = FIXTURE_VERSION
    const json = JSON.stringify(actual, null, 2) + '\n'
    if (process.env.SC42_UPDATE_EXPECTED) writeFileSync(EXPECTED, json)
    expect(actual).toEqual(JSON.parse(readFileSync(EXPECTED, 'utf8')))
  })

  it('writes sc42.txt, deletes the state file and task folders', () => {
    if (!run.result.ok) throw new Error()
    const out = join(run.home, '.sitcon-unwrapped')
    expect(readFileSync(join(out, 'sc42.txt'), 'utf8')).toBe(run.result.framed + '\n')
    expect(existsSync(join(out, 'state.json'))).toBe(false)
    expect(existsSync(join(out, 'tasks'))).toBe(false)
    expect(run.result.framed).toMatch(/^SC42\.1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{6}$/)
  })

  it('meta', () => {
    const m = payload[0]
    expect(m[MetaKey.nonce]).toBe(42130613)
    expect(m[MetaKey.generatedAt]).toBe(FINALIZE_AT)
    expect(m[MetaKey.tzOffset]).toBe(480)
    expect(m[MetaKey.modules]).toEqual([1, 2, 3])
    expect(m[MetaKey.year]).toBe(2026)
    expect(m[MetaKey.collectSeconds]).toBe(30)
    expect(m[MetaKey.agent]).toBe(0)
    expect(m[MetaKey.ranges].map((r) => r[0])).toEqual([
      SOURCE.git,
      SOURCE.claudeTranscripts,
      SOURCE.claudeHistory,
      SOURCE.codex,
      SOURCE.fish,
      SOURCE.zsh,
      SOURCE.bash,
    ])
  })

  it('git: dedup, author filter, skip rules, year bounds', () => {
    const g = payload[1]!
    // zebra 27 + secret 12 + clone 2 own (shared hashes counted once) + hidden 3 + rooted 2.
    expect(g[GitKey.commits]).toBe(46)
    expect(g[GitKey.repos][GitReposKey.active]).toBe(5)
    expect(g[GitKey.firstCommit]).toEqual([Date.parse('2026-01-01T00:10:00+08:00') / 1000, 480])
    expect(g[GitKey.commit42]).not.toBeNull()
    // Lock file, vendored, binary and >5000-line files never count; largest single kept file is 49 lines.
    expect(g[GitKey.linesAdded]).toBeLessThan(2000)
    expect(g[GitKey.linesDeleted]).toBeGreaterThanOrEqual(0)
    expect(g[GitKey.fixes]).toBe(4) // fix: login bug, 修正錯字, hotfix again, fix(core)
    expect(g[GitKey.reverts]).toBe(1)
    expect(g[GitKey.tzOffsets]).toEqual([
      [480, 42],
      [540, 4],
    ])
    expect(g[GitKey.tzChanges]).toBe(2)
    expect(g[GitKey.sessions][GitSessionKey.bursts]).toBeGreaterThanOrEqual(1)
    expect(g[GitKey.sessions][GitSessionKey.crossDayBursts]).toBeGreaterThanOrEqual(1)
    expect(g[GitKey.hourWeek].reduce((a, b) => a + b, 0)).toBe(46)
    expect(g[GitKey.weekly].reduce((a, b) => a + b, 0)).toBe(46)
    const top = g[GitKey.topRepos]
    expect(top[0]![0]).toBe(repoHash(42130613, 'canary-owner/canary-repo-zebra'))
    expect(top[0]![5]).toBe(27)
    expect(top[1]![5]).toBe(12)
  })

  it('agent: human-message rules, dedup, history merge, codex threads', () => {
    const a = payload[2]!
    // Claude: s-new 6 typed (dup uuid once), s-old 2; Codex: cx1 T1,T2,T3 (dup T1 once), cx0 T0a.
    expect(a[AgentKey.transcriptMessages]).toBe(12)
    // + 44 history days outside transcript days (the transcript-day and 2025 entries drop).
    expect(a[AgentKey.messages]).toBe(12 + 44 + 1)
    expect(a[AgentKey.sessions]).toBe(4) // s-new, s-old, cx1, cx0; subagent threads excluded
    expect(a[AgentKey.interrupts]).toBe(3)
    expect(a[AgentKey.planSessions]).toBe(2)
    expect(a[AgentKey.longestLoop]).toBe(2)
    expect(a[AgentKey.confirmLex]).toBe(1)
    expect(a[AgentKey.whyLex]).toBe(2)
    expect(a[AgentKey.usage]).toEqual([
      [1, 2, 8 + 45, 7],
      [2, 2, 4, 4],
    ])
    expect(a[AgentKey.replies]).toBe(11)
    expect(a[AgentKey.hourWeek].reduce((x, y) => x + y, 0)).toBe(a[AgentKey.messages])
    const tools = new Map(a[AgentKey.tools])
    expect(tools.get(toolId('Grep'))).toBe(2) // subagent tool calls count
    expect(tools.get(toolId('Bash'))).toBe(1 + 2) // Bash + exec_command (cx1, cx2 subagent)
    expect(tools.get(toolId('mcp__playwright__browser_click'))).toBe(1)
    expect(new Map(a[AgentKey.models]).get(modelId('claude-opus-5-5'))).toBe(3)
  })

  it('shell: first token, prefixes, typos, aliases, privacy filters', () => {
    const s = payload[3]!
    const top = new Map(s[ShellKey.top])
    expect(top.get(commandId('git')!)).toBe(6)
    expect([...top.keys()].every((k) => typeof k === 'number')).toBe(true)
    expect(s[ShellKey.typos]).toEqual([
      ['gti', commandId('git'), 3],
      ['claer', commandId('clear'), 2],
      ['sl', commandId('ls'), 1],
      ['cagro', commandId('cargo'), 1],
    ])
    expect(s[ShellKey.shells]).toEqual([1, 2, 3])
    expect(s[ShellKey.timed]).toBe(true)
  })
})
