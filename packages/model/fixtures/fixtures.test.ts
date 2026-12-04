import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { repoHash } from './repo-hash'
import { validateGitHubJson, validatePayloadJson, validateQuizJson } from './validate'

const ROLES = ['full', 'no-agent', 'no-github', 'quiz-only', 'sparse'] as const
const dir = import.meta.dirname
const load = (role: string, file: string): unknown =>
  JSON.parse(readFileSync(join(dir, role, file), 'utf8'))
const has = (role: string, file: string): boolean => existsSync(join(dir, role, file))

type P = Record<string, Record<string, unknown>>

describe('fixtures', () => {
  it('has exactly the five roles, each with payload.json and expected-notes.md', () => {
    const found = readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort()
    expect(found).toEqual([...ROLES].sort())
    for (const r of ROLES) {
      expect(has(r, 'payload.json')).toBe(true)
      expect(has(r, 'expected-notes.md')).toBe(true)
    }
  })

  for (const role of ROLES) {
    describe(role, () => {
      it('payload.json passes the schema (null = no payload)', () => {
        const p = load(role, 'payload.json')
        if (p === null) return
        expect(validatePayloadJson(p)).toEqual([])
      })
      it.runIf(has(role, 'github.json'))('github.json is a valid GitHubSnapshot', () => {
        expect(validateGitHubJson(load(role, 'github.json'))).toEqual([])
      })
      it.runIf(has(role, 'quiz.json'))('quiz.json is a valid QuizResult', () => {
        expect(validateQuizJson(load(role, 'quiz.json'))).toEqual([])
      })
    })
  }

  it('quiz-only has no payload and no github', () => {
    expect(load('quiz-only', 'payload.json')).toBeNull()
    expect(has('quiz-only', 'github.json')).toBe(false)
    expect(has('no-github', 'github.json')).toBe(false)
  })

  it('full matches the PLAN.md example numbers', () => {
    const p = load('full', 'payload.json') as P
    const git = p['1']!,
      agent = p['2']!,
      sem = p['4']!,
      leaks = p['5']!,
      shell = p['3']!
    expect(git['0']).toBe(1337)
    expect(git['7']).toContainEqual([1, 480]) // TypeScript 48%
    expect(git['8']).toBe(7) // 7 planets
    expect(git['10']).toBe(580) // 58% after midnight
    expect(agent['5']).toBe(1208) // questions
    expect(agent['6']).toBe(4213) // answers
    expect(agent['16']).toBe(23) // "你確定嗎"
    expect(agent['17']).toBe(58) // overrides
    expect(agent['12']).toBe(11) // longest loop
    const q = sem['4'] as number[][]
    const why = q.find((c) => c[0] === 1)![1]! / q.reduce((a, c) => a + c[1]!, 0)
    expect(Math.round(why * 100)).toBe(6) // 6% why
    const anger = sem['0'] as number[][]
    expect(anger[0]).toEqual([1, 34]) // I_DIDNT_ASK 34%
    const collab = sem['3'] as number[][]
    expect(Math.round((collab[0]![1]! / 32) * 100)).toBe(41) // SUPERVISOR 41%
    expect(leaks['2']).toBe(23)
    const items = leaks['0'] as number[][]
    expect(items.filter((i) => i[1] === 0).reduce((a, i) => a + i[4]!, 0)).toBe(7)
    expect(items.filter((i) => i[1] === 1).reduce((a, i) => a + i[4]!, 0)).toBe(16)
    expect((shell['2'] as unknown[][])[0]).toEqual(['gti', 1, 31])
    expect(p['0']!['9']).toBe(30) // "花了 30 秒"
    expect((git['18'] as Record<string, number>)['4']).toBeGreaterThan(0) // triangle switches
    expect(git['14']).toBeUndefined() // force pushes retired (G1 decision 2)
    expect(p['0']!['2']).toBeGreaterThanOrEqual(10_000_000) // nonce has >= 8 digits
  })

  it('repo hashes in full match the public repo and hide the private one', async () => {
    const p = load('full', 'payload.json') as P
    const nonce = p['0']!['2'] as number
    const top = p['1']!['19'] as number[][]
    const gh = load('full', 'github.json') as { publicRepos: { nameWithOwner: string }[] }
    const publicHashes = new Map<number, string>()
    for (const r of gh.publicRepos)
      publicHashes.set(await repoHash(nonce, r.nameWithOwner), r.nameWithOwner)
    expect(publicHashes.get(top[0]![0]!)).toBe('nat1an/unwrapped-demo')
    expect(publicHashes.has(top[1]![0]!)).toBe(false)
    expect(publicHashes.has(top[2]![0]!)).toBe(false) // contributed-to org repo not in publicRepos -> private
  })
})

describe('validator rejects', () => {
  const full = (): P => structuredClone(load('full', 'payload.json')) as P
  const issues = (p: unknown): string[] => validatePayloadJson(p).map((i) => i.path)

  it('unknown keys, missing keys and out-of-range values', () => {
    const a = full()
    a['0']!['99'] = 1
    expect(issues(a)).toContain('/0/99')
    const b = full()
    delete b['1']!['0']
    expect(issues(b)).toContain('/1/0')
    const c = full()
    c['1']!['10'] = 1001
    expect(issues(c)).toContain('/1/10')
  })
  it('unknown dictionary ids', () => {
    const p = full()
    ;(p['1']!['7'] as number[][])[0]![0] = 9999
    expect(issues(p)).toContain('/1/7/0/0')
  })
  it('module list not matching present modules', () => {
    const p = full()
    delete p['5']
    expect(issues(p)).toContain('/0/5')
  })
  it('long or unsafe verdicts', () => {
    const p = full()
    ;(p['4']!['5'] as string[])[0] = '看'.repeat(41)
    expect(issues(p)).toContain('/4/5/0')
    const q = full()
    ;(q['4']!['5'] as string[])[1] = '去 https://example.com 看'
    expect(issues(q)).toContain('/4/5/1')
  })
  it('a streak that starts before the repo or runs past the year', () => {
    const p = full()
    const row = (p['1']!['19'] as number[][])[0]!
    row[4] = row[1]! - 1
    expect(issues(p)).toContain('/1/19/0/4')
    const q = full()
    const r = (q['1']!['19'] as number[][])[0]!
    r[4] = Date.UTC(2026, 11, 31) / 86400000
    expect(issues(q)).toContain('/1/19/0/4')
  })
  it('the retired force-push key 14', () => {
    const p = full()
    p['1']!['14'] = 3
    expect(issues(p)).toContain('/1/14')
  })
  it('half-hour histogram that disagrees with hourWeek', () => {
    const p = full()
    const half = p['1']!['21'] as number[]
    half[0] = half[0]! + 1
    expect(issues(p)).toContain('/1/21/0')
  })
  it('accepts 0..3 verdicts but not 4', () => {
    const p = full()
    p['4']!['5'] = []
    expect(validatePayloadJson(p)).toEqual([])
    const q = full()
    q['4']!['5'] = ['一', '二', '三', '四']
    expect(issues(q)).toContain('/4/5')
  })
  it('overlong out-of-dictionary command names', () => {
    const p = full()
    ;(p['3']!['1'] as unknown[][])[18]![0] = 'x'.repeat(25)
    expect(issues(p)).toContain('/3/1/18/0')
  })
})
