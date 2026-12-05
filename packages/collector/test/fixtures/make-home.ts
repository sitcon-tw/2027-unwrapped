// Builds the fixture home in a temp directory: copies test/fixtures/home (agent logs, shell
// histories; `${HOME}` placeholders replaced) and generates git repos with fixed timestamps,
// so commit hashes, and therefore the expected payload, are stable.
//
// Layout under <base>:
//   home/code/canary-repo-zebra       github remote canary-owner/canary-repo-zebra, Jan-Mar
//   home/code/secret-canary-project   local only, Apr-May, Tokyo trip (+09:00), skip-rule files
//   home/projects/clone-of-zebra      clone of zebra (same hashes, deduplicated) + 2 own commits
//   home/deep/a/b/c/d/hidden-repo     below the walk depth, found through a transcript cwd
//   home/code/app/node_modules/pkg    pruned directory, never read
//   home/code/excluded-repo           removed with --exclude
//   outside/rooted-repo               outside home, added with --root

import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const FIXTURE_EMAILS = ['dev@canary.test', '12345+dev@users.noreply.github.com']
export const FIXTURE_NONCE = 42130613

/** Fake GitHub-token canary, assembled here so no source file holds a token-shaped literal. */
export const CANARY_GHP = ['gh', 'p_', 'CANARY'.repeat(5), '0001'].join('')

const STATIC = join(dirname(fileURLToPath(import.meta.url)), 'home')

const GIT_ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_TERMINAL_PROMPT: '0',
}

function git(cwd: string, args: string[], env: Record<string, string> = {}): string {
  return execFileSync(
    'git',
    ['-c', 'commit.gpgsign=false', '-c', 'init.defaultBranch=main', ...args],
    {
      cwd,
      env: { ...GIT_ENV, ...env },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  )
}

interface CommitSpec {
  /** ISO time with offset, e.g. 2026-01-05T10:00:00+08:00 */
  at: string
  msg: string
  files: Record<string, string | Buffer>
  email?: string
}

function init(dir: string): void {
  mkdirSync(dir, { recursive: true })
  git(dir, ['init', '-q'])
}

function commit(dir: string, c: CommitSpec): void {
  for (const [p, content] of Object.entries(c.files)) {
    mkdirSync(dirname(join(dir, p)), { recursive: true })
    writeFileSync(join(dir, p), content)
  }
  git(dir, ['add', '-A'])
  const email = c.email ?? FIXTURE_EMAILS[0]!
  git(dir, ['commit', '-q', '--allow-empty', '-m', c.msg], {
    GIT_AUTHOR_NAME: 'Dev',
    GIT_AUTHOR_EMAIL: email,
    GIT_COMMITTER_NAME: 'Dev',
    GIT_COMMITTER_EMAIL: email,
    GIT_AUTHOR_DATE: c.at,
    GIT_COMMITTER_DATE: c.at,
  })
}

const lines = (n: number, tag = 'x') =>
  Array.from({ length: n }, (_, i) => `${tag} ${i}`).join('\n') + '\n'

function copyStatic(src: string, dst: string, home: string): void {
  for (const name of readdirSync(src)) {
    const s = join(src, name)
    const d = join(dst, name)
    if (statSync(s).isDirectory()) {
      mkdirSync(d, { recursive: true })
      copyStatic(s, d, home)
    } else {
      writeFileSync(
        d,
        readFileSync(s, 'utf8').replaceAll('${HOME}', home).replaceAll('${CANARY_GHP}', CANARY_GHP),
      )
    }
  }
}

function zebra(dir: string): void {
  init(dir)
  git(dir, ['remote', 'add', 'origin', 'git@github.com:canary-owner/canary-repo-zebra.git'])
  // Before the year and on the year boundaries.
  commit(dir, {
    at: '2025-11-03T10:00:00+08:00',
    msg: 'initial commit',
    files: { 'README.md': lines(3) },
  })
  commit(dir, {
    at: '2025-12-31T23:30:00-05:00',
    msg: 'late 2025 in New York',
    files: { 'a.ts': lines(2) },
  })
  commit(dir, {
    at: '2026-01-01T00:10:00+08:00',
    msg: 'feat: new year commit',
    files: { 'a.ts': lines(5) },
  })
  // A burst: 6 commits in 25 minutes on a Saturday night crossing midnight.
  const burst = ['23:40', '23:45', '23:50', '23:55', '00:00', '00:05']
  burst.forEach((t, i) =>
    commit(dir, {
      at: `2026-01-${i < 4 ? '10' : '11'}T${t}:00+08:00`,
      msg: i === 2 ? 'fix: login bug' : `wip ${i}`,
      files: { [`src/burst${i}.ts`]: lines(10 + i) },
    }),
  )
  // Weekday daytime work, Jan 12 - Feb 20.
  for (let i = 0; i < 14; i++) {
    const day = new Date(Date.UTC(2026, 0, 12 + i * 3))
    const date = day.toISOString().slice(0, 10)
    commit(dir, {
      at: `${date}T${String(9 + (i % 8)).padStart(2, '0')}:${i % 2 ? '45' : '15'}:00+08:00`,
      msg:
        i === 3 ? '修正錯字' : i === 5 ? 'feat: add CANARY_MESSAGE_PURPLE_ELEPHANT' : `update ${i}`,
      files: {
        [`src/m${i}.${i % 3 === 0 ? 'py' : 'ts'}`]: lines(20 + i),
        'docs/notes.md': lines(i + 1, 'n'),
      },
    })
  }
  // Late night.
  commit(dir, {
    at: '2026-02-24T02:30:00+08:00',
    msg: 'Revert "feat: x"',
    files: { 'src/m1.ts': lines(3) },
  })
  commit(dir, {
    at: '2026-02-24T03:10:00+08:00',
    msg: 'hotfix again',
    files: { 'src/m2.ts': lines(4) },
  })
  // Skip rules: lock file, vendored, binary, huge file.
  commit(dir, {
    at: '2026-03-02T11:00:00+08:00',
    msg: 'chore: deps',
    files: {
      'pnpm-lock.yaml': lines(300),
      'vendor/lib/x.js': lines(200),
      'logo.png': Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 1, 2, 3, 0]),
      'gen/huge.ts': lines(6000),
      'src/ok.rs': lines(12),
    },
  })
  // Not the user: another author, and an email that contains the user's email as a substring.
  commit(dir, {
    at: '2026-03-03T11:00:00+08:00',
    msg: 'other author',
    files: { 'o.ts': lines(50) },
    email: 'other@canary.test',
  })
  commit(dir, {
    at: '2026-03-03T12:00:00+08:00',
    msg: 'not me',
    files: { 'p.ts': lines(50) },
    email: 'notdev@canary.test',
  })
  // GitHub noreply email counts.
  commit(dir, {
    at: '2026-03-04T15:00:00+08:00',
    msg: 'feat: via web',
    files: { 'q.go': lines(8) },
    email: FIXTURE_EMAILS[1],
  })
  // A merge commit (excluded by --no-merges).
  git(dir, ['checkout', '-q', '-b', 'side'])
  commit(dir, { at: '2026-03-05T10:00:00+08:00', msg: 'side work', files: { 'side.ts': lines(6) } })
  git(dir, ['checkout', '-q', 'main'])
  commit(dir, { at: '2026-03-05T11:00:00+08:00', msg: 'main work', files: { 'main.ts': lines(6) } })
  git(dir, ['merge', '-q', '--no-ff', '-m', 'Merge branch side', 'side'], {
    GIT_AUTHOR_NAME: 'Dev',
    GIT_AUTHOR_EMAIL: FIXTURE_EMAILS[0]!,
    GIT_COMMITTER_NAME: 'Dev',
    GIT_COMMITTER_EMAIL: FIXTURE_EMAILS[0]!,
    GIT_AUTHOR_DATE: '2026-03-05T12:00:00+08:00',
    GIT_COMMITTER_DATE: '2026-03-05T12:00:00+08:00',
  })
  // After the year.
  commit(dir, { at: '2027-01-01T00:30:00+08:00', msg: 'next year', files: { 'z.ts': lines(2) } })
}

function secret(dir: string): void {
  init(dir)
  commit(dir, {
    at: '2026-04-01T20:00:00+08:00',
    msg: 'init',
    files: { 'Cargo.toml': lines(5), 'Cargo.lock': lines(400) },
  })
  for (let i = 0; i < 6; i++) {
    commit(dir, {
      at: `2026-04-${String(2 + i).padStart(2, '0')}T21:${String(i * 5).padStart(2, '0')}:00+08:00`,
      msg: i === 1 ? 'fix(core): crash on start' : `core ${i}`,
      files: { [`src/lib${i}.rs`]: lines(30 + i * 3), Dockerfile: lines(i + 2, 'RUN') },
    })
  }
  // Tokyo trip.
  for (let i = 0; i < 4; i++) {
    commit(dir, {
      at: `2026-05-${String(10 + i).padStart(2, '0')}T14:00:00+09:00`,
      msg: `travel ${i}`,
      files: { [`py/t${i}.py`]: lines(15) },
    })
  }
  commit(dir, {
    at: '2026-05-20T10:00:00+08:00',
    msg: 'back home',
    files: { 'src/home.rs': lines(9) },
  })
}

function simple(dir: string, dates: string[], ext: string): void {
  init(dir)
  dates.forEach((at, i) =>
    commit(dir, { at, msg: `work ${i}`, files: { [`f${i}.${ext}`]: lines(7 + i) } }),
  )
}

/** Create the fixture under `base`; returns the paths the collector needs. */
export function makeFixtureHome(base: string): {
  home: string
  outside: string
  root: string
  exclude: string
} {
  const home = join(base, 'home')
  const outside = join(base, 'outside')
  mkdirSync(home, { recursive: true })
  mkdirSync(outside, { recursive: true })
  copyStatic(STATIC, home, home)

  const zebraDir = join(home, 'code', 'canary-repo-zebra')
  zebra(zebraDir)
  secret(join(home, 'code', 'secret-canary-project'))

  const clone = join(home, 'projects', 'clone-of-zebra')
  mkdirSync(join(home, 'projects'), { recursive: true })
  execFileSync('git', ['clone', '-q', zebraDir, clone], { env: GIT_ENV, stdio: 'ignore' })
  commit(clone, {
    at: '2026-06-06T16:00:00+08:00',
    msg: 'fork work',
    files: { 'fork.kt': lines(11) },
  })
  commit(clone, {
    at: '2026-06-06T16:20:00+08:00',
    msg: 'fork work 2',
    files: { 'fork2.kt': lines(13) },
  })

  simple(
    join(home, 'deep', 'a', 'b', 'c', 'd', 'hidden-repo'),
    ['2026-07-04T09:00:00+08:00', '2026-07-05T09:30:00+08:00', '2026-07-06T10:00:00+08:00'],
    'swift',
  )
  mkdirSync(join(home, 'deep', 'a', 'b', 'c', 'd', 'hidden-repo', 'src'), { recursive: true })
  simple(join(home, 'code', 'app', 'node_modules', 'pkg'), ['2026-08-01T09:00:00+08:00'], 'js')
  simple(
    join(home, 'code', 'excluded-repo'),
    ['2026-08-02T09:00:00+08:00', '2026-08-03T09:00:00+08:00'],
    'rb',
  )
  const rooted = join(outside, 'rooted-repo')
  simple(rooted, ['2026-10-10T19:00:00+08:00', '2026-10-11T19:00:00+08:00'], 'zig')
  return { home, outside, root: rooted, exclude: join(home, 'code', 'excluded-repo') }
}

// `node --experimental-strip-types test/fixtures/make-home.ts <dir>` builds a fixture by hand.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2]
  if (!dir) throw new Error('usage: make-home.ts <dir>')
  console.log(makeFixtureHome(dir))
}
