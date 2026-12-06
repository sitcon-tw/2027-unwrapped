// Identity detection (U2a): which commits are the user's, worked out on this machine from git
// config, `includeIf`, per-repo `user.email`, the GitHub noreply forms and `--emails` extras.
// Then the canary: neither the login nor any of those addresses reaches the payload or sc42.txt.

import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { decodeSync, GitKey, PayloadKey } from '@unwrapped/codec/node'
import { beforeAll, describe, expect, it } from 'vitest'

import { parseArgs } from '../src/args'
import { runCollect } from '../src/collect'
import { runFinalize } from '../src/finalize'
import { readCommits } from '../src/git/log'
import { commitWordMatcher } from '../src/git/words'
import { authorMatcher, isGithubLogin, resolveAuthor } from '../src/identity'

const LOGIN = 'Octo-Cat'
const GLOBAL = 'global-canary@example.test'
const WORK = 'work-canary@corp.test'
const SCHOOL = 'school-canary@uni.test'
const EXTRA = 'extra-canary@side.test'
const NOREPLY = 'octo-cat@users.noreply.github.com'
const NOREPLY_ID = '4242+octo-cat@users.noreply.github.com'

const GIT_ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_TERMINAL_PROMPT: '0',
}

function git(cwd: string, args: string[], env: Record<string, string> = {}): void {
  execFileSync('git', ['-c', 'commit.gpgsign=false', '-c', 'init.defaultBranch=main', ...args], {
    cwd,
    env: { ...GIT_ENV, ...env },
    stdio: 'ignore',
  })
}

function repo(dir: string, commits: { email: string; at: string }[], localEmail?: string): void {
  mkdirSync(dir, { recursive: true })
  git(dir, ['init', '-q'])
  if (localEmail) git(dir, ['config', 'user.email', localEmail])
  commits.forEach((c, i) => {
    writeFileSync(join(dir, `f${i}.ts`), `export const x${i} = ${i}\n`)
    git(dir, ['add', '-A'])
    git(dir, ['commit', '-q', '-m', `change ${i}`], {
      GIT_AUTHOR_NAME: 'Someone',
      GIT_AUTHOR_EMAIL: c.email,
      GIT_COMMITTER_NAME: 'Someone',
      GIT_COMMITTER_EMAIL: c.email,
      GIT_AUTHOR_DATE: c.at,
      GIT_COMMITTER_DATE: c.at,
    })
  })
}

let home: string
let work: string
let school: string
let shared: string

/**
 * ~/.gitconfig sets the global address and includes ~/.gitconfig-work for repos under ~/work/.
 * ~/code/school has its own user.email. ~/code/shared is where every address commits, next to
 * co-authors who must not count.
 */
beforeAll(() => {
  const base = mkdtempSync(join(tmpdir(), 'sc42-identity-'))
  home = join(base, 'home')
  mkdirSync(home, { recursive: true })
  writeFileSync(
    join(home, '.gitconfig'),
    `[user]\n\temail = ${GLOBAL}\n[includeIf "gitdir:~/work/"]\n\tpath = ~/.gitconfig-work\n`,
  )
  writeFileSync(join(home, '.gitconfig-work'), `[user]\n\temail = ${WORK}\n`)
  work = join(home, 'work', 'app')
  school = join(home, 'code', 'school')
  shared = join(home, 'code', 'shared')
  repo(work, [{ email: WORK, at: '2026-02-02T10:00:00+08:00' }])
  repo(school, [{ email: SCHOOL, at: '2026-03-03T10:00:00+08:00' }], SCHOOL)
  repo(shared, [
    { email: GLOBAL, at: '2026-04-01T10:00:00+08:00' },
    { email: WORK.toUpperCase(), at: '2026-04-02T10:00:00+08:00' },
    { email: SCHOOL, at: '2026-04-03T10:00:00+08:00' },
    { email: NOREPLY, at: '2026-04-04T10:00:00+08:00' },
    { email: NOREPLY_ID, at: '2026-04-05T10:00:00+08:00' },
    { email: EXTRA, at: '2026-04-06T10:00:00+08:00' },
    // Not the user: co-authors, and lookalikes of the user's addresses.
    { email: 'coauthor@example.test', at: '2026-04-07T10:00:00+08:00' },
    { email: '99+someone-else@users.noreply.github.com', at: '2026-04-08T10:00:00+08:00' },
    { email: 'xocto-cat@users.noreply.github.com', at: '2026-04-09T10:00:00+08:00' },
    { email: 'a+octo-cat@users.noreply.github.com', at: '2026-04-10T10:00:00+08:00' },
    { email: `not-${GLOBAL}`, at: '2026-04-11T10:00:00+08:00' },
  ])
})

describe('--github', () => {
  it('accepts GitHub logins', () => {
    for (const ok of ['a', 'octocat', 'Octo-Cat', 'a-b-c', 'x'.repeat(39), '0day']) {
      expect(isGithubLogin(ok), ok).toBe(true)
      const cmd = parseArgs(['collect', '--nonce', '1', '--github', ok])
      expect(cmd.kind === 'collect' && cmd.github).toBe(ok)
    }
  })

  it('rejects anything else and the CLI exits non-zero (an error command)', () => {
    for (const bad of [
      '',
      '-octo',
      'octo-',
      'oc--to',
      'x'.repeat(40),
      'octo cat',
      'octo_cat',
      'octo;rm',
      '$(id)',
      'a@b',
      '貓',
    ]) {
      expect(isGithubLogin(bad), bad).toBe(false)
      expect(parseArgs(['collect', '--nonce', '1', `--github=${bad}`]).kind, bad).toBe('error')
    }
  })

  it('is optional', () => {
    const cmd = parseArgs(['collect', '--nonce', '1'])
    expect(cmd.kind === 'collect' && cmd.github).toBeNull()
  })
})

describe('authorMatcher', () => {
  it('matches exact addresses case-insensitively and both noreply forms', () => {
    const m = authorMatcher([GLOBAL.toUpperCase()], LOGIN)
    expect(m.matches(GLOBAL)).toBe(true)
    expect(m.matches(NOREPLY)).toBe(true)
    expect(m.matches(NOREPLY_ID.toUpperCase())).toBe(true)
    expect(m.matches('xocto-cat@users.noreply.github.com')).toBe(false)
    expect(m.matches('a+octo-cat@users.noreply.github.com')).toBe(false)
    expect(m.matches('+octo-cat@users.noreply.github.com')).toBe(false)
    expect(m.matches('99+someone-else@users.noreply.github.com')).toBe(false)
    expect(m.matches(`not-${GLOBAL}`)).toBe(false)
  })

  it('is empty without any address or login', () => {
    expect(authorMatcher([], null).empty).toBe(true)
    expect(authorMatcher([], 'octocat').empty).toBe(false)
  })

  it('ignores an invalid login instead of building a pattern from it', () => {
    const m = authorMatcher([], 'bad login')
    expect(m.empty).toBe(true)
    expect(m.matches('bad login@users.noreply.github.com')).toBe(false)
  })
})

describe('resolveAuthor on fixture repos', () => {
  it('unites global, includeIf, per-repo, noreply and extra addresses', async () => {
    const author = await resolveAuthor({
      home,
      env: {},
      github: LOGIN,
      extras: [EXTRA],
      repos: [work, school, shared],
    })
    const commits = await readCommits(shared, author, 2026, commitWordMatcher)
    // Global, work (upper-cased), school, both noreply forms, extra: 6 of 11.
    expect(commits).toHaveLength(6)
  })

  it('finds the includeIf address only through a repo under ~/work/', async () => {
    const without = await resolveAuthor({
      home,
      env: {},
      github: null,
      extras: [],
      repos: [shared],
    })
    expect(without.matches(GLOBAL)).toBe(true)
    expect(without.matches(WORK)).toBe(false)
    expect(without.matches(SCHOOL)).toBe(false)
    expect(without.matches(NOREPLY)).toBe(false)
    const withWork = await resolveAuthor({
      home,
      env: {},
      github: null,
      extras: [],
      repos: [shared, work],
    })
    expect(withWork.matches(WORK)).toBe(true)
  })

  it('needs no flags at all when git config knows the user', async () => {
    const author = await resolveAuthor({ home, env: {}, github: null, extras: [], repos: [] })
    const commits = await readCommits(shared, author, 2026, commitWordMatcher)
    expect(commits).toHaveLength(1)
  })
})

describe('identity canary', () => {
  it('neither the login nor any address reaches the payload, the string or sc42.txt', async () => {
    const collected = await runCollect({
      modules: ['git'],
      emails: [EXTRA],
      github: LOGIN,
      nonce: 42130613,
      year: 2026,
      roots: [],
      excludes: [],
      home,
      env: {},
      pathDirs: [],
      now: () => 1796389170,
    })
    expect(collected.state.warnings).toEqual([])
    const result = await runFinalize({ home, env: {}, now: () => 1796389200, clipboard: false })
    if (!result.ok) throw new Error(result.issues.join('; '))
    const decoded = decodeSync(result.framed)
    if (!decoded.ok) throw new Error(decoded.error.kind)
    // Every commit of the three repos that is the user's: 1 + 1 + 6.
    expect(decoded.payload[PayloadKey.git]?.[GitKey.commits]).toBe(8)
    const file = readFileSync(join(home, '.sitcon-unwrapped', 'sc42.txt'), 'utf8')
    const json = JSON.stringify(decoded.payload).toLowerCase()
    for (const c of [
      LOGIN,
      'octo-cat',
      'octo',
      GLOBAL,
      WORK,
      SCHOOL,
      EXTRA,
      'canary',
      'example.test',
      'corp.test',
      'noreply',
    ]) {
      for (const v of [c, c.toLowerCase(), c.toUpperCase()]) {
        expect(result.framed).not.toContain(v)
        expect(file).not.toContain(v)
      }
      expect(json).not.toContain(c.toLowerCase())
    }
  })
})
