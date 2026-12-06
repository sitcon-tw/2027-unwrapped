// One test (or more) per derived value of data-matrix §2–§3, mostly on the fixtures, with
// small mutations for the threshold edges. The full snapshots live in fixtures.snap.test.ts.

import type { Payload } from '@unwrapped/codec'
import { describe, expect, it } from 'vitest'

import { clone, load } from './__tests__/load'
import { angerPeak } from './act2'
import { openSource, relationshipStatus, techAge, timeMachine } from './act1'
import { buildViewModel, type BuildOptions } from './build'
import type { Section, ViewModel } from './types'

const NOW = Date.parse('2026-12-20T12:00:00+08:00')
const vmOf = (role: Parameters<typeof load>[0], opts: BuildOptions = {}): ViewModel => {
  const f = load(role)
  return buildViewModel(f.payload, f.github, f.quiz, { now: NOW, ...opts })
}
const value = <T>(s: Section<T>): T => {
  if (!s.ok) throw new Error(`section missing: ${s.reason}`)
  return s.value
}
const full = (): Payload => clone(load('full').payload!)
const gh = load('full').github!

describe('meta', () => {
  it('display name, verdict agent, answers, solo interlude', () => {
    const vm = vmOf('full')
    expect(vm.meta.displayName).toBe('Nathan')
    expect(vm.meta.verdictAgent).toEqual({ id: 1, name: 'Claude Code' })
    expect(vm.meta.answers).toEqual({ count: 4213, source: 'agent' })
    expect(vm.meta.soloInterlude).toBe(false)
    const noAgent = vmOf('no-agent')
    expect(noAgent.meta.answers).toEqual({ count: 388, source: 'git' })
    expect(noAgent.meta.soloInterlude).toBe(true)
    expect(noAgent.meta.verdictAgent).toBeNull()
    expect(vmOf('quiz-only').meta.soloInterlude).toBe(false)
  })
  it('nickname when there is no GitHub; seed from login or nickname', () => {
    const a = vmOf('no-github', { nickname: '  Neko ' })
    expect(a.meta.displayName).toBe('Neko')
    expect(vmOf('no-github', { nickname: 'Neko' }).meta.seed).toBe(a.meta.seed)
    expect(vmOf('no-github', { nickname: 'Other' }).meta.seed).not.toBe(a.meta.seed)
  })
  it('agent range = primary agent transcript range (B card 資料期間)', () => {
    expect(vmOf('full').meta.agentRange).toEqual({ from: '2026-11-05', to: '2026-12-05' })
    expect(vmOf('no-github').meta.agentRange).toEqual({ from: '2026-09-01', to: '2026-12-05' })
    expect(vmOf('no-agent').meta.agentRange).toBeNull()
    expect(vmOf('full').meta.ranges.map((r) => r.source)).toContain('CLAUDE_HISTORY')
  })
  it('nonce mismatch only warns', () => {
    expect(vmOf('full', { expectedNonce: 42130613 }).meta.nonceMismatch).toBe(false)
    expect(vmOf('full', { expectedNonce: 12345678 }).meta.nonceMismatch).toBe(true)
    expect(vmOf('full').meta.nonceMismatch).toBe(false)
  })
})

describe('act 1', () => {
  it('prologue seconds', () => {
    expect(value(vmOf('full')['prologue-computing']).seconds).toBe(30)
    expect(value(vmOf('no-agent')['prologue-computing']).seconds).toBe(12)
  })
  it('first answer: both, one, none', () => {
    const v = value(vmOf('full')['first-answer'])
    expect(v.firstCommit).toMatchObject({ date: '2026-01-02', hour: 1, minute: 13 })
    expect(v.firstAgentRequest).toMatchObject({ date: '2026-01-05', hour: 10, minute: 24 })
    expect(value(vmOf('no-agent')['first-answer']).firstAgentRequest).toBeNull()
    const p = full()
    delete p[1]
    delete p[2]
    expect(buildViewModel(p, gh, null)['first-answer']).toEqual({ ok: false, reason: 'module-off' })
  })
  it('year in answers, 42nd commit and message', () => {
    const v = value(vmOf('full')['year-in-answers'])
    expect(v).toMatchObject({ commits: 1337, source: 'git', activeDays: 214 })
    expect(v.commit42).toMatchObject({ date: '2026-02-03', hour: 1, minute: 42 })
    expect(v.message42).not.toBeNull()
    expect(v.githubContributions).toBe(gh.totalContributions)
    const sparse = value(vmOf('sparse')['year-in-answers'])
    expect(sparse.commit42).toBeNull()
    expect(sparse.message42).toBeNull()
  })
  it('year in answers falls back to GitHub contributions without git', () => {
    const p = full()
    delete p[1]
    const v = value(buildViewModel(p, gh, null)['year-in-answers'])
    expect(v).toMatchObject({ source: 'github', commits: gh.totalContributions, linesAdded: null })
    expect(buildViewModel(p, null, null)['year-in-answers'].ok).toBe(false)
  })
  it('universe composition and babel fish', () => {
    const v = value(vmOf('full')['universe-composition'])
    expect(v.planets[0]).toEqual({
      languageId: 1,
      key: 'typescript',
      name: 'TypeScript',
      share: 480,
    })
    expect(v.languageCount).toBe(7)
    expect(v.babelFish).toBe(true)
    const s = value(vmOf('sparse')['universe-composition'])
    expect(s.planets).toHaveLength(1)
    expect(s.babelFish).toBe(false)
  })
  it('tech age follows the tech-birth-years.json worked example', () => {
    // shell: git 600, make 200, vim 200; languages TypeScript 700, C 300 -> 1998; C and make.
    const p = full()
    p[3]![1] = [
      [1, 600],
      [120, 200],
      [4, 200],
    ]
    p[1]![7] = [
      [1, 700],
      [8, 300],
    ]
    const v = value(techAge(p))
    expect(v.birthYear).toBe(1998)
    expect(v.culprits.map((c) => c.name)).toEqual(['C', 'make'])
    expect(v.scored).toBe(5)
    expect(vmOf('sparse')['tech-age']).toEqual({ ok: false, reason: 'too-little-data' })
  })
  it('relationship status picks by strength and explains with evidence', () => {
    expect(value(relationshipStatus(load('full').payload!))).toEqual({
      code: 'TRIANGLE',
      evidence: { kind: 'switches', count: 57 },
    })
    expect(value(relationshipStatus(load('no-agent').payload!))).toEqual({
      code: 'SINGLE',
      evidence: { kind: 'created', count: 11 },
    })
    expect(relationshipStatus(load('sparse').payload!)).toEqual({
      ok: false,
      reason: 'too-little-data',
    })
  })
  it('relationship: revert-only COMPLICATED and STEADY percent', () => {
    const p = full()
    p[1]![13] = 60
    p[1]![18] = { ...p[1]![18], 3: 0 } // no alternation: TRIANGLE gated out
    expect(value(relationshipStatus(p)).code).toBe('COMPLICATED')
    const q = full()
    q[1]![18] = { 0: 1, 1: 0, 2: 0, 3: 0, 4: 0 }
    q[1]![8] = 1
    ;(q[1]![19] as unknown as number[][])[0]![5] = 1300
    expect(value(relationshipStatus(q))).toEqual({
      code: 'STEADY',
      evidence: { kind: 'top-repo-share', pct: 97 },
    })
  })
  it('answer journeys match public repos by salted hash', () => {
    const v = value(vmOf('full')['answer-journeys'])
    expect(v.repos.map((r) => r.name)).toEqual([
      'nat1an/unwrapped-demo',
      'nat1an/sitcon-2027-site',
      'nat1an/thesis-notes',
    ])
    expect(v.repos[0]).toMatchObject({ firstDay: '2026-01-02', longestStreak: 23, commits: 512 })
    expect(v.repos[0]!.streak).toEqual({ from: '2026-01-12', to: '2026-02-03' })
    expect(value(vmOf('no-github')['answer-journeys']).repos.every((r) => r.name === null)).toBe(
      true,
    )
    expect(value(vmOf('no-agent')['answer-journeys']).repos.map((r) => r.name)).toContain(
      'mei-lin/leetcode-2026',
    )
    expect(value(vmOf('sparse')['answer-journeys']).repos[0]!.longestStreak).toBe(3)
  })
  it('command playlist: top 10, four seeded options with #1, typo gate', () => {
    const v = value(vmOf('full')['command-playlist'])
    expect(v.top).toHaveLength(10)
    expect(v.top[0]).toEqual({ name: 'git', count: 9120, id: 1 })
    expect(v.guessOptions).toHaveLength(4)
    expect(v.guessOptions).toContainEqual(v.top[0])
    expect(new Set(v.guessOptions.map((o) => o.name)).size).toBe(4)
    expect(v.guessOptions.every((o) => v.top.some((t) => t.name === o.name))).toBe(true)
    expect(value(vmOf('full')['command-playlist']).guessOptions).toEqual(v.guessOptions)
    expect(v.topTypo).toEqual({ typed: 'gti', intended: 'git', count: 31 })
    const na = value(vmOf('no-agent')['command-playlist'])
    expect(na.topTypo?.count).toBe(3)
    expect(na.caveats.truncated).toBe(true)
    const p = full()
    ;(p[3]![2] as unknown as unknown[][])[0]![2] = 2
    p[3]![2] = [p[3]![2][0]!]
    p[3]![3] = 2
    expect(value(buildViewModel(p, gh, null)['command-playlist']).topTypo).toBeNull()
    const q = full()
    q[3]![7] = 3
    expect(buildViewModel(q, gh, null)['command-playlist']).toEqual({
      ok: false,
      reason: 'too-little-data',
    })
    expect(vmOf('sparse')['command-playlist']).toEqual({ ok: false, reason: 'module-off' })
  })
  it('time machine', () => {
    expect(value(vmOf('full')['time-machine'])).toMatchObject({
      firstRepoYear: 2019,
      yearsCoding: 8,
    })
    expect(vmOf('no-github')['time-machine']).toEqual({ ok: false, reason: 'no-github' })
    const g = { ...gh, firstRepoYear: 2026 }
    expect(buildViewModel(full(), g, null)['time-machine']).toEqual({
      ok: false,
      reason: 'too-little-data',
    })
  })
  describe('private repos (OAuth repo scope)', () => {
    /** The full fixture with `names` marked private in `publicRepos`. */
    const withPrivate = (...names: string[]) => ({
      ...gh,
      publicRepos: gh.publicRepos.map((r) =>
        names.includes(r.nameWithOwner) ? { ...r, isPrivate: true } : r,
      ),
    })
    it('names stay, flagged, so the screen shows them and share frames can hide them', () => {
      const vm = buildViewModel(full(), withPrivate('nat1an/unwrapped-demo'), null)
      expect(value(vm['top-project'])).toMatchObject({
        name: 'nat1an/unwrapped-demo',
        isPrivate: true,
      })
      expect(value(vm['answer-journeys']).repos.map((r) => [r.name, r.isPrivate] as const)).toEqual(
        [
          ['nat1an/unwrapped-demo', true],
          ['nat1an/sitcon-2027-site', false],
          ['nat1an/thesis-notes', false],
        ],
      )
      // 1.9: by the publicRepos flag, or by the yearTopRepos entry's own.
      const g = withPrivate('nat1an/unwrapped-demo')
      g.yearTopRepos = g.yearTopRepos!.map((r) =>
        r.nameWithOwner === 'nat1an/dotfiles' ? { ...r, isPrivate: true } : r,
      )
      const rows = value(timeMachine(g)).topRepos
      expect(rows.filter((r) => r.isPrivate).map((r) => r.name)).toEqual([
        'nat1an/dotfiles',
        'nat1an/unwrapped-demo',
      ])
    })
    it('nothing is private without the flag; an unmatched repo has no name to hide', () => {
      const vm = vmOf('full')
      expect(value(vm['top-project']).isPrivate).toBe(false)
      expect(value(vm['answer-journeys']).repos.some((r) => r.isPrivate)).toBe(false)
      expect(value(vm['time-machine']).topRepos.some((r) => r.isPrivate)).toBe(false)
      const none = value(vmOf('no-github')['answer-journeys']).repos
      expect(none.every((r) => r.name === null && !r.isPrivate)).toBe(true)
    })
    it('1.8 falls back to public repos only: a private repo is not open source', () => {
      const g = {
        ...gh,
        login: 'nat1an',
        mergedExternalPullRequests: 2,
        externalMergedRepos: [],
        externalOpenedRepos: [],
        publicRepos: [
          { nameWithOwner: 'acme/internal-api', isPrivate: true },
          { nameWithOwner: 'sitcon-tw/2027' },
          { nameWithOwner: 'nat1an/dotfiles' },
        ],
      }
      const o = value(openSource(g))
      expect(o.externalRepos.map((r) => r.nameWithOwner)).toEqual(['sitcon-tw/2027'])
      expect(o.externalRepoCount).toBe(1)
    })
  })
})

describe('celebrity match', () => {
  it('six raw features and three matches', () => {
    const v = value(vmOf('full')['celebrity-match'])
    expect(v.raw).toMatchObject({ night: 580, burst: 420, volume: 1337, breadth: 2307 })
    expect(v.raw.iterate).toBeCloseTo((201 + 23) / 1337)
    expect(v.raw.collab).toBeCloseTo(gh.mergedExternalPullRequests / gh.pullRequests)
    expect(v.matches).toHaveLength(3)
    for (let i = 1; i < 3; i++)
      expect(v.matches[i - 1]!.similarity).toBeGreaterThanOrEqual(v.matches[i]!.similarity)
  })
  it('collab is null without GitHub, and null is never a reason', () => {
    const v = value(vmOf('no-github')['celebrity-match'])
    expect(v.raw.collab).toBeNull()
    expect(v.scores.collab).toBeNull()
    for (const m of value(vmOf('full')['celebrity-match']).matches)
      for (const r of m.reasons) expect(r.contribution).toBeGreaterThan(0)
  })
  it('skips below 30 commits', () => {
    expect(vmOf('sparse')['celebrity-match']).toEqual({ ok: false, reason: 'too-little-data' })
  })
})

describe('act 2', () => {
  it('agent lineup', () => {
    const v = value(vmOf('full')['agent-lineup'])
    expect(v.agents.map((a) => a.name)).toEqual(['Claude Code', 'Codex'])
    expect(v.sessions).toBe(227)
    expect(v.range).toEqual({ from: '2026-11-05', to: '2026-12-05' })
    expect(value(vmOf('no-github')['agent-lineup']).agents[0]!.name).toBe('Codex')
    expect(vmOf('no-agent')['agent-lineup']).toEqual({ ok: false, reason: 'module-off' })
  })
  it('anger reasons, peak and loop', () => {
    const v = value(vmOf('full')['anger-reasons'])
    expect(v.reasons[0]).toEqual({ code: 'I_DIDNT_ASK', id: 1, share: 340, count: 34 })
    expect(v.reasons.some((r) => r.id === 0)).toBe(false)
    expect(v.peak).toEqual({ fromHour: 1, toHour: 3, ratio: 3.2 })
    expect(v.longestLoop).toBe(11)
    expect(v.sampleSize).toBe(100)
  })
  it('anger peak below 1.5x is hidden; flat profile has no peak', () => {
    const hw = Array.from({ length: 168 }, () => 10)
    expect(
      angerPeak(
        Array.from({ length: 24 }, () => 1),
        hw,
      ),
    ).toBeNull()
    const hours = Array.from({ length: 24 }, (_, h) => (h === 3 || h === 4 ? 4 : 1))
    expect(angerPeak(hours, hw)).toEqual({ fromHour: 3, toHour: 5, ratio: 4 })
  })
  it('anger: fewer than 10 non-OTHER -> too-little-data; short loops hidden', () => {
    const p = full()
    p[4]![0] = [
      [0, 95],
      [1, 5],
    ]
    expect(buildViewModel(p, gh, null)['anger-reasons']).toEqual({
      ok: false,
      reason: 'too-little-data',
    })
    const q = full()
    q[2]![12] = 3
    expect(value(buildViewModel(q, gh, null)['anger-reasons']).longestLoop).toBeNull()
  })
  it('collab styles', () => {
    const v = value(vmOf('full')['collab-styles'])
    expect(v.top).toEqual({ code: 'SUPERVISOR', share: 406 })
    expect(Math.round(v.top.share / 10)).toBe(41)
    const p = full()
    p[4]![7] = [100, 4, 120]
    expect(buildViewModel(p, gh, null)['collab-styles']).toEqual({
      ok: false,
      reason: 'too-little-data',
    })
  })
  it('mostly harmless: sources, example key rule', () => {
    const v = value(vmOf('full')['mostly-harmless'])
    expect(v.total).toBe(23)
    expect(v.bySource).toEqual({ pasted: 7, agentRead: 16, shell: 0 })
    expect(v.exampleKeySeen).toBe(true)
    expect(v.onlyExampleKeys).toBe(false)
    const p = full()
    p[5] = { 0: [], 1: true, 2: 0 }
    expect(value(buildViewModel(p, gh, null)['mostly-harmless']).onlyExampleKeys).toBe(true)
  })
  it('agent persona HDMI vs quiz LDMJ', () => {
    const v = value(vmOf('full')['agent-persona'])
    expect(v.code).toBe('HDMI')
    expect(v.basis).toBe('data')
    expect(v.quizCompare).toEqual({ quizCode: 'LDMJ', differing: ['energy', 'process'] })
    expect(v.axes[2].semantic).toBe(true)
    expect(v.axes[0].semantic).toBe(false)
    expect(
      value(vmOf('full', { selections: { selfMbti: 'INFP' } })['agent-persona']).selfMbti,
    ).toBe('INFP')
  })
  it('agent persona threshold at 30 transcript messages', () => {
    expect(vmOf('sparse')['agent-persona'].ok).toBe(true)
    const p = clone(load('sparse').payload!)
    p[2]![18] = 29
    p[2]![5] = Math.min(p[2]![5], 29)
    expect(buildViewModel(p, null, null)['agent-persona']).toEqual({
      ok: false,
      reason: 'too-little-data',
    })
  })
  it('universe twin: 32 x i16 vector and gift command', () => {
    const v = value(vmOf('full')['universe-twin'])
    expect(v.vector).toHaveLength(32)
    expect(v.vector.every((x) => Number.isInteger(x) && x >= -32768 && x <= 32767)).toBe(true)
    expect(v.giftCommand).toBe(1)
    expect(value(vmOf('sparse')['universe-twin']).giftCommand).toBeNull()
  })
})

describe('act 3', () => {
  it('three whys: semantic share, lexicon fallback, zeros shown', () => {
    expect(value(vmOf('full')['three-whys'])).toEqual({
      questions: 1208,
      why: { share: 58, count: 70, source: 'semantic' },
      confirms: 23,
      overrides: 58,
    })
    expect(value(vmOf('sparse')['three-whys'])).toEqual({
      questions: 9,
      why: { share: 111, count: 1, source: 'lexicon' },
      confirms: 0,
      overrides: 0,
    })
  })
  it('agent verdict: 1..3 lines, 0 -> too-little-data', () => {
    const v = value(vmOf('full')['agent-verdict'])
    expect(v.verdicts).toHaveLength(3)
    expect(v.agentName).toBe('Claude Code')
    expect(v.answers).toEqual({ count: 4213, source: 'agent' })
    const p = full()
    p[4]![5] = []
    expect(buildViewModel(p, gh, null)['agent-verdict']).toEqual({
      ok: false,
      reason: 'too-little-data',
    })
    expect(vmOf('sparse')['agent-verdict']).toEqual({ ok: false, reason: 'module-off' })
  })
  it('bring your question: CTA switch and draft', () => {
    const before = vmOf('full', { now: Date.parse('2027-01-15T23:59:30+08:00') })
    const after = vmOf('full', { now: Date.parse('2027-01-16T00:00:00+08:00') })
    expect(value(before['bring-your-question']).cta).toBe('cfp')
    expect(value(after['bring-your-question']).cta).toBe('tickets')
    expect(value(before['bring-your-question']).draft).toBe(load('full').quiz!.question)
  })
  it('credits use the answer count', () => {
    expect(value(vmOf('full').credits).answers).toBe(4213)
    expect(value(vmOf('no-agent').credits).answers).toBe(388)
  })
})

describe('cards', () => {
  it('A: bento stats, languages, tech age, relationship badge and typo', () => {
    const a = value(vmOf('full').cards.A)
    expect(a).toMatchObject({
      commits: 1337,
      topLanguage: { name: 'TypeScript', share: 480 },
      lateNight: 580,
      relationship: { code: 'TRIANGLE' },
    })
    expect(a.languages.length).toBeGreaterThan(0)
    expect(vmOf('quiz-only').cards.A.ok).toBe(false)
  })
  it('B: data with top anger and collab; quiz version without them', () => {
    const b = value(vmOf('full', { selections: { selfMbti: 'INTJ' } }).cards.B)
    expect(b).toMatchObject({
      code: 'HDMI',
      basis: 'data',
      topAnger: { code: 'I_DIDNT_ASK', share: 340 },
      topCollab: { code: 'SUPERVISOR', share: 406 },
      range: { from: '2026-11-05', to: '2026-12-05' },
      selfMbti: 'INTJ',
    })
    const q = value(vmOf('quiz-only').cards.B)
    expect(q.basis).toBe('quiz')
    expect(q.code).toBe('LAFJ')
    expect(q.axes.map((x) => x.position)).toEqual([
      { kind: 'quiz', highVotes: 0 },
      { kind: 'quiz', highVotes: 1 },
      { kind: 'quiz', highVotes: 2 },
      { kind: 'quiz', highVotes: 2 },
    ])
    expect(q.topAnger).toBeNull()
    expect(q.range).toBeNull()
    expect(vmOf('no-agent').cards.B.ok).toBe(false)
  })
  it('C: chosen verdict, own question, quiz question', () => {
    const c = value(vmOf('full', { selections: { verdictIndex: 2 } }).cards.C)
    expect(c.text).toBe(load('full').payload![4]![5][2])
    expect(c).toMatchObject({ basis: 'agent', agentName: 'Claude Code', questions: 1208 })
    const own = value(vmOf('no-agent', { selections: { question: 'why?' } }).cards.C)
    expect(own).toMatchObject({
      basis: 'own-question',
      text: 'why?',
      agentName: null,
      questions: 388,
    })
    expect(vmOf('no-agent').cards.C).toEqual({ ok: false, reason: 'not-started' })
    const quiz = value(vmOf('quiz-only').cards.C)
    expect(quiz).toMatchObject({ basis: 'quiz', questions: null, whys: null })
    expect(quiz.text).toBe(load('quiz-only').quiz!.question)
  })
  it('LEAK: pasted findings by type and 0-leak safe badge', () => {
    const l = value(vmOf('full').cards.LEAK)
    expect(l.byType.reduce((s, x) => s + x.count, 0)).toBe(7)
    expect(l.byType).toContainEqual({ code: 'AWS', count: 1 })
    expect(l.byType).toContainEqual({ code: 'OPENAI', count: 3 })
    expect(l.total).toBe(23)
    expect(vmOf('quiz-only').cards.LEAK.ok).toBe(false)
  })
})
