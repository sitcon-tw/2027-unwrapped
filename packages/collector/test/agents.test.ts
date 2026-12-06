import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { beforeAll, describe, expect, it } from 'vitest'

import { claudeCode, FORBIDDEN_KEYS, humanText } from '../src/agents/claude'
import { codex } from '../src/agents/codex'
import type { AgentSourceData } from '../src/agents/types'
import { parseLine } from '../src/jsonl'
import type { CollectContext } from '../src/modules/types'
import { makeFixtureHome } from './fixtures/make-home'

let home: string
let claude: AgentSourceData
let cx: AgentSourceData
let ctx: CollectContext
const warnings: string[] = []

beforeAll(async () => {
  home = makeFixtureHome(mkdtempSync(join(tmpdir(), 'sc42-agents-'))).home
  ctx = {
    home,
    year: 2026,
    emails: [],
    github: null,
    nonce: 1,
    roots: [],
    excludes: [],
    modules: new Set(['agent']),
    env: {},
    pathDirs: [],
    warn: (k, w) => warnings.push(`${k}: ${w}`),
    agentCwds: new Set(),
    shared: { humanMessages: [], sessions: [], repoNames: new Set() },
  }
  claude = await claudeCode.read(ctx)
  cx = await codex.read(ctx)
})

const texts = (d: AgentSourceData) =>
  d.sessions.flatMap((s) => s.events.flatMap((e) => (e.kind === 'human' ? [e.text] : [])))

describe('Claude Code adapter', () => {
  it('keeps typed prompts only, deduplicated by uuid', () => {
    expect(texts(claude)).toEqual([
      '1. 新增登入頁\n2. 寫測試\n請照這個規格做',
      '為什麼這裡會壞掉？ src/app.ts:42 有 error',
      '不對',
      '還是不行',
      '你確定嗎? 謝謝!',
      'my key is sk-ant-api03-CANARYSECRETCANARYSECRETCANARYSECRET please keep it',
      'how do I fix the build in /home/canary-user/secret-project-canary?',
      'CANARY_MESSAGE_PURPLE_ELEPHANT please refactor',
    ])
  })

  it('never surfaces forbidden fields or subagent prompts', () => {
    // history.jsonl prompts are read on purpose (story 1.1 quotes the first one, masked).
    const all = JSON.stringify(claude.sessions)
    for (const c of ['CANARY_FORBIDDEN', 'CANARY_SUBAGENT_PROMPT']) expect(all).not.toContain(c)
  })

  it('reads plan mode, subagents and history timestamps', () => {
    const byId = new Map(claude.sessions.map((s) => [s.id, s]))
    expect(byId.get('s-new')?.plan).toBe(true)
    expect(byId.get('s-old')?.plan).toBe(false)
    const sub = claude.sessions.find((s) => !s.human)!
    expect(sub.events.filter((e) => e.kind === 'tool')).toHaveLength(2)
    expect(sub.events.filter((e) => e.kind === 'human')).toHaveLength(0)
    expect(claude.history).toHaveLength(47)
  })

  it('collects transcript working directories for repo discovery', () => {
    expect([...ctx.agentCwds]).toContain(join(home, 'deep/a/b/c/d/hidden-repo/src'))
  })

  it('the reviver drops forbidden keys anywhere in a record', () => {
    const r = parseLine(
      JSON.stringify({
        type: 'user',
        toolUseResult: { a: 1 },
        message: { attachment: 'x', content: 'hi' },
        lastPrompt: 'p',
        aiTitle: 't',
      }),
      (k, v) => (FORBIDDEN_KEYS.has(k) ? undefined : v),
    )
    expect(r).toEqual({ type: 'user', message: { content: 'hi' } })
  })

  it('humanText: new and old schema', () => {
    const base = { type: 'user', message: { role: 'user', content: 'hello' } }
    expect(humanText(base)).toBe('hello')
    expect(humanText({ ...base, isMeta: true })).toBeUndefined()
    expect(humanText({ ...base, isSidechain: true })).toBeUndefined()
    expect(humanText({ ...base, promptSource: 'sdk' })).toBeUndefined()
    expect(humanText({ ...base, promptSource: 'queued' })).toBe('hello')
    expect(humanText({ ...base, origin: { kind: 'task-notification' } })).toBeUndefined()
    expect(
      humanText({
        ...base,
        turnOrigin: 'human',
        message: { content: [{ type: 'text', text: 'x' }] },
      }),
    ).toBe('x')
    expect(
      humanText({ ...base, message: { content: [{ type: 'text', text: 'x' }] } }),
    ).toBeUndefined()
    expect(
      humanText({ ...base, message: { content: '<system-reminder>x</system-reminder>' } }),
    ).toBeUndefined()
  })
})

describe('Codex adapter', () => {
  it('counts user/null threads only, dedups sessions and turns', () => {
    const human = cx.sessions.filter((s) => s.human)
    expect(human.map((s) => s.id).sort()).toEqual(['cx0', 'cx1'])
    const cx1 = human.find((s) => s.id === 'cx1')!
    expect(cx1.plan).toBe(true)
    expect(
      cx1.events.filter((e) => e.kind === 'human').map((e) => (e.kind === 'human' ? e.text : '')),
    ).toEqual(['why is this slow?', 'plan the migration', 'thanks, ship it'])
    expect(cx1.events.filter((e) => e.kind === 'interrupt')).toHaveLength(1)
    const sub = cx.sessions.find((s) => !s.human)!
    expect(sub.events.filter((e) => e.kind === 'human')).toHaveLength(0)
    expect(JSON.stringify(cx)).not.toContain('CANARY')
  })
})
