import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { repoHash as referenceHash } from '../../model/fixtures/repo-hash'
import {
  graphemes,
  isNumberedSpec,
  isOverride,
  isQuestion,
  isShortCorrection,
} from '../src/agents/lexicon'
import { parseArgs } from '../src/args'
import { copyToClipboard } from '../src/clipboard'
import { commandId, languageOf, modelId, toolId } from '../src/dicts'
import { runFinalize } from '../src/finalize'
import { longestStreak } from '../src/git/features'
import { escapeBre, skippedPath } from '../src/git/log'
import { repoHash } from '../src/git/repo-hash'
import { commitWordMatcher } from '../src/git/words'
import { painter } from '../src/output/ansi'
import { bannerGrid, renderBanner, seedOf } from '../src/output/banner'
import { commandName, parseBash, parseFish, parseZsh } from '../src/shell/parse'
import { TYPO_VOCABULARY as CODEC_TYPO_VOCABULARY } from '../../codec/src/validate'
import { intendedCommand, TYPO_VOCABULARY } from '../src/shell/typo'
import { isoOffset, localTime, weekIndex } from '../src/time'

describe('args', () => {
  it('parses collect with the prompt flags', () => {
    expect(
      parseArgs([
        'collect',
        '--modules',
        'git,agent,shell,semantic,leaks',
        '--emails',
        'a@b,c@d',
        '--nonce',
        '4213',
        '--root',
        'x',
        '--root',
        'y',
        '--exclude',
        'z',
      ]),
    ).toEqual({
      kind: 'collect',
      modules: ['git', 'agent', 'shell', 'semantic', 'leaks'],
      emails: ['a@b', 'c@d'],
      github: null,
      nonce: 4213,
      roots: ['x', 'y'],
      excludes: ['z'],
      year: 2026,
      agent: false,
    })
  })
  it('takes --agent on collect and finalize', () => {
    expect(parseArgs(['collect', '--nonce', '1', '--agent'])).toMatchObject({ agent: true })
    expect(parseArgs(['finalize', '--agent'])).toEqual({
      kind: 'finalize',
      clipboard: true,
      agent: true,
    })
  })
  it('rejects bad input without throwing', () => {
    expect(parseArgs(['collect', '--nonce', 'abc']).kind).toBe('error')
    expect(parseArgs(['collect', '--nonce', '1', '--modules', 'git,spy']).kind).toBe('error')
    expect(parseArgs(['collect', '--nonce', '99999999999']).kind).toBe('error')
    expect(parseArgs(['--bogus']).kind).toBe('error')
    expect(parseArgs(['finalize'])).toEqual({ kind: 'finalize', clipboard: true, agent: false })
    expect(parseArgs(['finalize', '--no-clipboard'])).toEqual({
      kind: 'finalize',
      clipboard: false,
      agent: false,
    })
    expect(parseArgs(['-v']).kind).toBe('version')
    expect(parseArgs([]).kind).toBe('help')
  })
})

describe('time', () => {
  it('local time uses the record offset, weekday 0 = Monday', () => {
    const t = localTime(Date.parse('2026-01-11T00:05:00+08:00') / 1000, 480)
    expect([t.year, t.month, t.date, t.hour, t.weekday]).toEqual([2026, 1, 11, 0, 6])
    expect(localTime(Date.parse('2026-01-01T00:00:00Z') / 1000, 0).day).toBe(20454)
  })
  it('offsets and ISO weeks', () => {
    expect(isoOffset('2026-01-01T00:00:00+08:00')).toBe(480)
    expect(isoOffset('2026-01-01T00:00:00-0530')).toBe(-330)
    expect(isoOffset('2026-01-01T00:00:00Z')).toBe(0)
    expect(weekIndex(20454, 2026)).toBe(0) // Thu 2026-01-01 is ISO week 1
    expect(weekIndex(20818, 2026)).toBe(52) // Thu 2026-12-31 is ISO week 53
  })
})

describe('dictionaries', () => {
  it('maps files, models and tools', () => {
    expect(languageOf('src/a.TS')).toBe(languageOf('b.ts'))
    expect(languageOf('docker/Dockerfile')).not.toBe(0)
    expect(languageOf('noext')).toBe(0)
    expect(modelId('gpt-5.1-codex-max')).toBe(6)
    expect(modelId('claude-opus-5-5')).toBe(1)
    expect(modelId('mystery')).toBe(0)
    expect(toolId('exec_command')).toBe(toolId('Bash'))
    expect(toolId('mcp__github__x')).toBe(18)
    expect(toolId('mcp__playwright__click')).toBe(17)
  })
})

describe('git helpers', () => {
  it('skip rules', () => {
    expect(skippedPath('pnpm-lock.yaml')).toBe(true)
    expect(skippedPath('x/Cargo.lock')).toBe(true)
    expect(skippedPath('vendor/a.go')).toBe(true)
    expect(skippedPath('a/node_modules/b.js')).toBe(true)
    expect(skippedPath('dist/app.min.js')).toBe(true)
    expect(skippedPath('src/vendors.ts')).toBe(false)
  })
  it('escapes emails for --author', () => {
    expect(escapeBre('a.b+c@x.dev')).toBe('a\\.b+c@x\\.dev')
  })
  it('commit words', () => {
    expect(commitWordMatcher.fix('fix(ui): x')).toBe(true)
    expect(commitWordMatcher.fix('prefix things')).toBe(false)
    expect(commitWordMatcher.fix('Revert "x"')).toBe(false)
    expect(commitWordMatcher.revert('Revert "feat: x"')).toBe(true)
    expect(commitWordMatcher.revert('回滾版本')).toBe(true)
    expect(commitWordMatcher.fix('修正錯字')).toBe(true)
  })
  it('longest streak, earliest on ties', () => {
    expect(longestStreak([5, 1, 2, 3, 7, 8, 9])).toEqual([3, 1])
    expect(longestStreak([])).toEqual([0, 0])
  })
  it('repo hash matches the web reference implementation', async () => {
    for (const [nonce, id] of [
      [42130613, 'sitcon-tw/2027-unwrapped'],
      [1, 'local:0123abcd'],
      [4294967295, 'Owner/Name'],
    ] as const) {
      expect(repoHash(nonce, id)).toBe(await referenceHash(nonce, id))
    }
  })
})

describe('shell', () => {
  it('first token, prefixes stripped', () => {
    expect(commandName('sudo -u root apt update')).toBe('apt')
    expect(commandName('env FOO=1 BAR=2 npm test')).toBe('npm')
    expect(commandName('FOO=1 make')).toBe('make')
    expect(commandName('time nohup ./run.sh')).toBe('./run.sh')
    expect(commandName('\\ls')).toBe('ls')
    expect(commandName('(cd x && make)')).toBe('cd')
    expect(commandName('   ')).toBeUndefined()
    expect(commandName('# comment')).toBeUndefined()
  })
  it('parses fish, zsh and bash', () => {
    expect([
      ...parseFish(['- cmd: git push', '  when: 1767225600', '  paths:', '    - x', '- cmd: ls']),
    ]).toEqual([
      { name: 'git', at: 1767225600 },
      { name: 'ls', at: undefined },
    ])
    expect([...parseZsh([': 1767225600:0;make \\', 'continued', 'plain'])]).toEqual([
      { name: 'make', at: 1767225600 },
      { name: 'plain', at: undefined },
    ])
    expect([...parseBash(['#1767225600', 'git status', 'ls'])]).toEqual([
      { name: 'git', at: 1767225600 },
      { name: 'ls', at: undefined },
    ])
  })
  it('typos', () => {
    expect(TYPO_VOCABULARY.get('claer')).toBe(commandId('clear'))
    expect(TYPO_VOCABULARY.get('gitt')).toBe(commandId('git'))
    for (const [typo, id] of TYPO_VOCABULARY) {
      expect(commandId(typo)).toBeUndefined()
      expect(typeof id).toBe('number')
    }
    // The codec validator accepts exactly the typos the collector can emit.
    expect([...TYPO_VOCABULARY]).toEqual([...CODEC_TYPO_VOCABULARY])
    // Custom names are never typos, even when close to a command by substitution.
    expect(intendedCommand('acme-deploy', new Set())).toBeUndefined()
    expect(intendedCommand('gut', new Set())).toBeUndefined()
    expect(intendedCommand('gti', new Set())).toBe(commandId('git'))
    expect(intendedCommand('sl', new Set())).toBe(commandId('ls'))
    expect(intendedCommand('sl', new Set(['sl']))).toBeUndefined() // installed: not a typo
    expect(intendedCommand('ll', new Set())).toBeUndefined() // common alias
    expect(intendedCommand('git', new Set())).toBeUndefined()
    expect(intendedCommand('zzzzzz', new Set())).toBeUndefined()
  })
})

describe('lexicon', () => {
  it('classifies messages', () => {
    expect(graphemes('👍🏽好')).toBe(2)
    expect(isQuestion('這樣可以嗎')).toBe(true)
    expect(isQuestion('do it now')).toBe(false)
    expect(isShortCorrection('不對')).toBe(true)
    expect(isShortCorrection('不對，請你把整個模組重新寫過一次，包含測試與文件')).toBe(false)
    expect(isOverride('不要用這個方法')).toBe(true)
    expect(isNumberedSpec('1. a\n2. b')).toBe(true)
    expect(isNumberedSpec('1. only one')).toBe(false)
  })
})

describe('output', () => {
  const seed = seedOf('SC42.1.abc.def')
  it('banner spells SITCON 2027, hides a 42 and is deterministic', () => {
    const rows = bannerGrid(seed).map((r) => r.map((c) => c.ch).join(''))
    expect(rows.join('\n')).toContain('42')
    expect(rows.join('').split('@').length).toBeGreaterThan(100) // the lettering
    expect(bannerGrid(seed)).toEqual(bannerGrid(seed))
    expect(bannerGrid(seed + 1)).not.toEqual(bannerGrid(seed))
    expect(rows.join('')).toMatch(/^[ -~]*$/) // ASCII only
  })
  it('NO_COLOR disables colour', () => {
    expect(renderBanner(seed, painter({ NO_COLOR: '1', FORCE_COLOR: '1' }, true))).not.toContain(
      '\x1b[',
    )
    expect(renderBanner(seed, painter({}, true))).toContain('\x1b[')
  })
})

describe('finalize edge cases', () => {
  it('refuses without collected state', async () => {
    const home = mkdtempSync(join(tmpdir(), 'sc42-empty-'))
    expect(await runFinalize({ home, env: {}, clipboard: false })).toMatchObject({
      ok: false,
      reason: 'no-state',
    })
  })
  it('clipboard failure is not fatal', () => {
    expect(copyToClipboard('x', [['definitely-not-a-command-sc42'], ['false']])).toBeUndefined()
    expect(copyToClipboard('x', [['definitely-not-a-command-sc42'], ['cat']])).toBe('cat')
  })
})
