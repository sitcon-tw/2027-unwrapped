// Builds the package (tsup, which copies the rubrics into dist/rubrics) and runs `collect` from
// the built dist/cli.js on the fixture home: every rubric path in the task files must exist and
// point inside the package's dist/rubrics.

import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { beforeAll, describe, expect, it } from 'vitest'

import { B5_EMAIL, B5_NONCE, makeB5Home } from './fixture-home'
import { RUBRIC } from './tasks'

const PKG = resolve(import.meta.dirname, '..', '..')
const DIST = join(PKG, 'dist')

let tasks: Record<string, Record<string, unknown>>

beforeAll(() => {
  execFileSync(join(PKG, 'node_modules', '.bin', 'tsup'), [], {
    cwd: PKG,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const { home } = makeB5Home()
  const env: Record<string, string | undefined> = { ...process.env, HOME: home }
  for (const k of ['XDG_DATA_HOME', 'CLAUDE_CONFIG_DIR', 'CODEX_HOME', 'ZDOTDIR', 'HISTFILE'])
    delete env[k]
  execFileSync(
    process.execPath,
    [
      join(DIST, 'cli.js'),
      'collect',
      '--modules',
      'git,agent,shell,semantic,leaks',
      '--emails',
      B5_EMAIL,
      '--nonce',
      String(B5_NONCE),
    ],
    { env, stdio: ['ignore', 'pipe', 'pipe'] },
  )
  const dir = join(home, '.sitcon-unwrapped', 'tasks')
  tasks = Object.fromEntries(
    readdirSync(dir).map((f) => [
      f.replace(/\.json$/, ''),
      JSON.parse(readFileSync(join(dir, f), 'utf8')) as Record<string, unknown>,
    ]),
  )
}, 120_000)

describe('built package', () => {
  it('dist/rubrics holds every rubric', () => {
    for (const f of Object.values(RUBRIC))
      expect(existsSync(join(DIST, 'rubrics', f)), f).toBe(true)
  })

  it('collect from dist writes task files whose rubric paths exist inside dist/rubrics', () => {
    expect(Object.keys(tasks).sort()).toEqual(['anger', 'questions', 'sessions', 'verdict'])
    const paths = Object.values(tasks).flatMap((t) =>
      [t.rubric, t.axesRubric].filter((p): p is string => typeof p === 'string'),
    )
    expect(paths).toHaveLength(5)
    for (const p of paths) {
      expect(p.startsWith(join(DIST, 'rubrics') + '/'), p).toBe(true)
      expect(existsSync(p), p).toBe(true)
    }
  })
})
