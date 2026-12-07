// Fixture snapshots, the PLAN.md example numbers on `full`, the per-story decision table, and
// (with B3_EVIDENCE=1) the evidence files in evidence/B3/.

import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { load, ROLES } from './__tests__/load'
import { available, availableWithServices } from './availability'
import { buildViewModel } from './build'
import {
  celebrityDistribution,
  decisionTableMarkdown,
  distributionMarkdown,
  HOT_SHARE,
} from './report'
import { STORY_IDS, type StoryId, type ViewModel } from './types'

const NOW = Date.parse('2026-12-20T12:00:00+08:00')
const vms: Record<string, ViewModel> = Object.fromEntries(
  ROLES.map((r) => {
    const f = load(r)
    return [r, buildViewModel(f.payload, f.github, { now: NOW })]
  }),
)
const EVIDENCE = join(import.meta.dirname, '..', '..', '..', 'evidence', 'B3')

describe('fixture snapshots', () => {
  for (const r of ROLES) it(r, () => expect(vms[r]).toMatchSnapshot())
})

describe('full matches the PLAN.md examples', () => {
  const vm = vms.full!
  const v = <K extends StoryId>(id: K): Extract<ViewModel[K], { ok: true }>['value'] => {
    const s = vm[id]
    if (!s.ok) throw new Error(`${id}: ${s.reason}`)
    return s.value
  }
  it('numbers', () => {
    expect(v('prologue-computing').seconds).toBe(30) // 算好了，花了 30 秒
    expect(v('first-answer').firstCommit).toMatchObject({ date: '2026-01-02', hour: 1, minute: 13 })
    expect(v('first-answer').firstAgentRequest?.date).toBe('2026-01-05')
    expect(v('year-in-answers').commit42).toMatchObject({ date: '2026-02-03', hour: 1, minute: 42 })
    expect(v('universe-composition').languageCount).toBe(7) // 7 顆行星
    expect(v('universe-composition').planets[0]).toMatchObject({ name: 'TypeScript', share: 480 })
    expect(v('universe-composition').babelFish).toBe(true)
    expect(v('time-machine')).toMatchObject({ firstRepoYear: 2019, yearsCoding: 8 })
    expect(v('anger-reasons').reasons[0]).toMatchObject({ code: 'I_DIDNT_ASK', share: 340 })
    expect(v('anger-reasons').peak).toMatchObject({ fromHour: 1, toHour: 3 })
    expect(Math.round(v('anger-reasons').peak!.ratio)).toBe(3) // 3 倍
    expect(v('anger-reasons').longestLoop).toBe(11)
    expect(Math.round(v('collab-styles').top.share / 10)).toBe(41) // 41% 監工型
    expect(v('mostly-harmless')).toMatchObject({
      total: 23,
      bySource: { pasted: 7, agentRead: 16 },
    })
    expect(v('agent-persona').code).toBe('HDMI')
    expect(v('three-whys').questions).toBe(1208)
    expect(Math.round(v('three-whys').why.share / 10)).toBe(6) // 6% 為什麼
    expect(v('three-whys').confirms).toBe(23)
    expect(v('three-whys').overrides).toBe(58)
    expect(v('agent-verdict').answers?.count).toBe(4213)
    expect(v('command-playlist').topTypo).toEqual({ typed: 'gti', intended: 'git', count: 31 })
    expect(v('top-project').commits).toBe(512)
    expect(vm.meta.agentRange).toEqual({ from: '2026-11-05', to: '2026-12-05' })
  })
  it('stories: all have data; mostly-harmless plays with agent', () => {
    // The memory stories need a web AI's answer, which the full fixture does not have.
    for (const id of STORY_IDS.filter((x) => !x.startsWith('memory-')))
      expect([id, vm[id].ok]).toEqual([id, true])
  })
})

describe('decision table', () => {
  const table: Record<string, Partial<Record<StoryId, boolean>>> = {
    'no-agent': {
      'agent-lineup': false,
      'anger-reasons': false,
      'collab-styles': false,
      'mostly-harmless': false,
      'agent-persona': false,
      'universe-twin': false,
      'three-whys': false,
      'agent-verdict': false,
      'time-machine': true,
      'celebrity-match': true,
      credits: true,
    },
    'no-github': { 'time-machine': false, 'answer-journeys': true, 'celebrity-match': true },
    sparse: {
      'tech-age': false,
      'top-project': false,
      'command-playlist': false,
      'time-machine': false,
      'celebrity-match': false,
      'anger-reasons': false,
      'collab-styles': false,
      'agent-verdict': false,
      'mostly-harmless': false,
      'agent-persona': true,
      'three-whys': true,
      'answer-journeys': true,
      'agent-lineup': true,
    },
  }
  for (const [role, expected] of Object.entries(table))
    it(role, () => {
      for (const [id, want] of Object.entries(expected))
        expect([id, available(vms[role]!, id as StoryId)]).toEqual([id, want])
    })
  it('github-only plays only what GitHub feeds, and no act 2', () => {
    const plays = STORY_IDS.filter((id) => available(vms['github-only']!, id))
    expect(plays).toEqual([
      'prologue-computing',
      'month-guess',
      'year-in-answers',
      'open-source',
      'time-machine',
      'bring-your-question',
      'credits',
    ])
  })
  it('no agent data skips the whole of act 2', () => {
    for (const id of [
      'agent-lineup',
      'anger-reasons',
      'collab-styles',
      'mostly-harmless',
      'agent-persona',
      'universe-twin',
    ] as const)
      expect([id, available(vms['no-agent']!, id)]).toEqual([id, false])
  })
  it('universe-twin needs the backend feature and no decline', () => {
    const base = {
      features: { cards: true, twins: true, questions: true, github: true },
      backendStatus: 'online' as const,
    }
    expect(
      availableWithServices(vms.full!, 'universe-twin', {
        ...base,
        twin: { status: 'not-joined' },
      }),
    ).toBe(true)
    expect(
      availableWithServices(vms.full!, 'universe-twin', { ...base, twin: { status: 'declined' } }),
    ).toBe(false)
    expect(
      availableWithServices(vms.full!, 'universe-twin', {
        ...base,
        features: { ...base.features, twins: false },
        twin: { status: 'not-joined' },
      }),
    ).toBe(false)
  })
})

describe('celebrity distribution', () => {
  it('no celebrity wins more than 15% of 2,000 synthetic users', () => {
    const rows = celebrityDistribution(2000, 7)
    expect(rows.reduce((s, r) => s + r.top1, 0)).toBeCloseTo(1)
    expect(rows[0]!.top1).toBeLessThanOrEqual(HOT_SHARE)
  })
})

it.runIf(process.env.B3_EVIDENCE === '1')(
  'writes evidence/B3',
  () => {
    mkdirSync(EVIDENCE, { recursive: true })
    const n = 10_000
    const seed = 42
    writeFileSync(
      join(EVIDENCE, 'celebrity-distribution.md'),
      distributionMarkdown(celebrityDistribution(n, seed), n, seed),
    )
    writeFileSync(join(EVIDENCE, 'decision-table.md'), decisionTableMarkdown(vms))
    for (const r of ROLES)
      writeFileSync(join(EVIDENCE, `vm-${r}.json`), JSON.stringify(vms[r], null, 2))
  },
  120_000,
)
