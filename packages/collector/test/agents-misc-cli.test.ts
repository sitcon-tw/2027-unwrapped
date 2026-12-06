import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { beforeAll, describe, expect, it } from 'vitest'

import { aider, classify, localEpoch } from '../src/agents/aider'
import { amp } from '../src/agents/amp'
import { augment } from '../src/agents/augment'
import { factoryDroid } from '../src/agents/droid'
import { openhands } from '../src/agents/openhands'
import { pi } from '../src/agents/pi'
import type { AgentAdapter, AgentSourceData } from '../src/agents/types'
import type { CollectContext } from '../src/modules/types'

const CANARY = 'CANARY_FORBIDDEN'

function put(path: string, body: string | object) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, typeof body === 'string' ? body : JSON.stringify(body))
}

const jsonl = (rows: object[]) => rows.map((r) => JSON.stringify(r)).join('\n') + '\n'

function makeCtx(
  home: string,
  env: Record<string, string> = {},
  roots: string[] = [],
): CollectContext & {
  warnings: string[]
} {
  const warnings: string[] = []
  return {
    home,
    year: 2026,
    emails: [],
    github: null,
    nonce: 1,
    roots,
    excludes: [],
    modules: new Set(['agent']),
    env,
    pathDirs: [],
    warn: (k, w) => warnings.push(`${k}: ${w}`),
    agentCwds: new Set(),
    shared: { humanMessages: [], sessions: [], repoNames: new Set() },
    warnings,
  }
}

const texts = (d: AgentSourceData) =>
  d.sessions.flatMap((s) => s.events.flatMap((e) => (e.kind === 'human' ? [e.text] : [])))
const kinds = (d: AgentSourceData, k: string) =>
  d.sessions.flatMap((s) => s.events.filter((e) => e.kind === k))
const models = (d: AgentSourceData) =>
  d.sessions.flatMap((s) => s.events.flatMap((e) => (e.kind === 'reply' ? [e.model] : [])))
const tools = (d: AgentSourceData) =>
  d.sessions.flatMap((s) => s.events.flatMap((e) => (e.kind === 'tool' ? [e.name] : [])))

describe.each<[string, AgentAdapter]>([
  ['pi', pi],
  ['droid', factoryDroid],
  ['amp', amp],
  ['aider', aider],
  ['openhands', openhands],
  ['augment', augment],
])('%s with no data', (_, adapter) => {
  it('returns nothing and does not warn', async () => {
    const ctx = makeCtx(mkdtempSync(join(tmpdir(), 'misc-empty-')))
    const d = await adapter.read(ctx)
    expect(d).toEqual({ sessions: [], history: [] })
    expect(ctx.warnings).toEqual([])
  })
})

describe('Pi adapter', () => {
  let d: AgentSourceData
  let ctx: ReturnType<typeof makeCtx>
  beforeAll(async () => {
    const home = mkdtempSync(join(tmpdir(), 'misc-pi-'))
    const dir = join(home, '.pi', 'agent', 'sessions', '--home-me-proj--')
    const header = (id: string, extra = {}) => ({
      type: 'session',
      version: 3,
      id,
      timestamp: '2026-03-01T10:00:00.000Z',
      cwd: '/home/me/proj',
      ...extra,
    })
    const base = [
      header('s1'),
      { type: 'model_change', id: 'm0', timestamp: '2026-03-01T10:00:00.500Z', modelId: 'gpt-x' },
      {
        type: 'message',
        id: 'a1',
        parentId: null,
        timestamp: '2026-03-01T10:00:01.000Z',
        message: { role: 'user', content: [{ type: 'text', text: 'fix the build' }] },
      },
      {
        type: 'message',
        id: 'a2',
        parentId: 'a1',
        timestamp: '2026-03-01T10:00:02.000Z',
        message: {
          role: 'assistant',
          model: 'claude-opus-5-5',
          content: [
            { type: 'thinking', thinking: CANARY },
            { type: 'toolCall', id: 'c1', name: 'bash', arguments: { command: CANARY } },
          ],
          stopReason: 'toolUse',
        },
      },
      {
        type: 'message',
        id: 'a3',
        parentId: 'a2',
        timestamp: '2026-03-01T10:00:03.000Z',
        message: {
          role: 'toolResult',
          toolCallId: 'c1',
          toolName: 'bash',
          content: [{ type: 'text', text: CANARY }],
        },
      },
      {
        type: 'message',
        id: 'a4',
        parentId: 'a3',
        timestamp: '2026-03-01T10:00:04.000Z',
        message: { role: 'assistant', content: [], stopReason: 'aborted' },
      },
      {
        type: 'custom_message',
        id: 'a5',
        parentId: 'a4',
        timestamp: '2026-03-01T10:00:05.000Z',
        customType: 'x',
        content: CANARY,
      },
      {
        type: 'message',
        id: 'a6',
        parentId: 'a4',
        timestamp: '2026-03-01T10:00:06.000Z',
        message: { role: 'user', content: '/exit' },
      },
      {
        type: 'message',
        id: 'a7',
        parentId: 'a4',
        timestamp: '2026-03-01T10:00:07.000Z',
        message: { role: 'bashExecution', command: CANARY, output: CANARY },
      },
      {
        type: 'message',
        id: 'a8',
        parentId: 'a4',
        timestamp: '2026-03-01T10:00:08.000Z',
        message: {
          role: 'user',
          content: [
            { type: 'text', text: '<skill name="x">CANARY_SKILL</skill>\n\nrun the skill' },
          ],
        },
      },
    ]
    put(join(dir, '2026-03-01T10-00-00-000Z_s1.jsonl'), jsonl(base))
    // A fork: new header, copies of a1..a2 with the same ids and timestamps, then a new prompt.
    put(
      join(dir, '2026-03-02T10-00-00-000Z_s2.jsonl'),
      jsonl([
        header('s2', { parentSession: 'x' }),
        base[2]!,
        base[3]!,
        {
          type: 'message',
          id: 'b1',
          parentId: 'a2',
          timestamp: '2026-03-02T10:00:01.000Z',
          message: { role: 'user', content: 'a forked question' },
        },
      ]),
    )
    ctx = makeCtx(home)
    d = await pi.read(ctx)
  })

  it('keeps typed prompts, drops slash commands, skill blocks and injected roles', () => {
    expect(texts(d)).toEqual(['fix the build', 'run the skill', 'a forked question'])
  })
  it('counts replies with models, tools, interrupts; forks are deduplicated', () => {
    expect(models(d)).toEqual(['claude-opus-5-5', 'gpt-x'])
    expect(tools(d)).toEqual(['bash'])
    expect(kinds(d, 'interrupt')).toHaveLength(1)
    expect(d.sessions.map((s) => s.id)).toEqual(['s1', 's2'])
  })
  it('collects the cwd and never surfaces tool data', () => {
    expect([...ctx.agentCwds]).toEqual(['/home/me/proj'])
    const all = JSON.stringify(d)
    expect(all).not.toContain(CANARY)
    expect(all).not.toContain('CANARY_SKILL')
  })
  it('honours PI_CODING_AGENT_SESSION_DIR', async () => {
    const home = mkdtempSync(join(tmpdir(), 'misc-pi2-'))
    const flat = join(home, 'elsewhere')
    put(
      join(flat, 'x.jsonl'),
      jsonl([
        { type: 'session', id: 'z', timestamp: '2026-01-01T00:00:00Z', cwd: '/z' },
        {
          type: 'message',
          id: 'q',
          timestamp: '2026-01-01T00:00:01Z',
          message: { role: 'user', content: 'hi' },
        },
      ]),
    )
    const r = await pi.read(makeCtx(home, { PI_CODING_AGENT_SESSION_DIR: flat }))
    expect(texts(r)).toEqual(['hi'])
  })
})

describe('Factory Droid adapter', () => {
  let d: AgentSourceData
  let ctx: ReturnType<typeof makeCtx>
  beforeAll(async () => {
    const home = mkdtempSync(join(tmpdir(), 'misc-droid-'))
    const dir = join(home, '.factory', 'sessions', '-home-me-proj')
    const msg = (id: string, ts: string, message: object) => ({
      type: 'message',
      id,
      timestamp: ts,
      message,
    })
    put(
      join(dir, 'u1.jsonl'),
      jsonl([
        { type: 'session_start', id: 'u1', title: CANARY, cwd: '/home/me/proj' },
        msg('m1', '2026-04-01T09:00:00Z', {
          role: 'user',
          content: [{ type: 'text', text: '<system-reminder>CANARY_REMINDER</system-reminder>' }],
        }),
        msg('m2', '2026-04-01T09:00:01Z', {
          role: 'user',
          content: [
            {
              type: 'text',
              text: '<system-reminder>CANARY_REMINDER</system-reminder>\nadd a login page',
            },
          ],
        }),
        msg('m3', '2026-04-01T09:00:02Z', {
          role: 'user',
          visibility: 'llm_only',
          content: [{ type: 'text', text: 'CANARY_INJECTED' }],
        }),
        msg('m4', '2026-04-01T09:00:03Z', {
          role: 'assistant',
          modelId: 'claude-sonnet-5',
          content: [
            { type: 'text', text: 'ok' },
            { type: 'tool_use', id: 't1', name: 'Execute', input: { command: CANARY } },
          ],
        }),
        msg('m5', '2026-04-01T09:00:04Z', {
          role: 'user',
          content: [{ type: 'tool_result', tool_use_id: 't1', content: CANARY }],
        }),
        msg('m6', '2026-04-01T09:00:05Z', {
          role: 'assistant',
          content: [{ type: 'tool_use', id: 't2', name: 'Read', input: { path: CANARY } }],
        }),
        { type: 'todo_state', todos: CANARY },
        { type: 'agent_turn_outcome', timestamp: '2026-04-01T09:00:06Z', outcome: 'cancelled' },
        msg('m7', '2026-04-01T09:00:07Z', {
          role: 'user',
          visibility: 'user_only',
          content: [{ type: 'text', text: 'CANARY_NOTICE' }],
        }),
      ]),
    )
    put(join(dir, 'u1.settings.json'), { model: 'fallback-model', apiKey: CANARY })
    // Subagent session started by a Task tool.
    put(
      join(dir, 'u2.jsonl'),
      jsonl([
        { type: 'session_start', id: 'u2', cwd: '/home/me/proj', callingSessionId: 'u1' },
        msg('n1', '2026-04-01T09:01:00Z', {
          role: 'user',
          content: [{ type: 'text', text: 'CANARY_SUBAGENT_PROMPT' }],
        }),
        msg('n2', '2026-04-01T09:01:01Z', {
          role: 'assistant',
          modelId: 'm',
          content: [{ type: 'tool_use', id: 't3', name: 'Grep', input: {} }],
        }),
      ]),
    )
    // The same session file in a second slug dir counts once.
    put(join(home, '.factory', 'sessions', 'dup', 'u2.jsonl'), 'x')
    ctx = makeCtx(home)
    d = await factoryDroid.read(ctx)
  })

  it('keeps typed prompts only, stripping leading reminders', () => {
    expect(texts(d)).toEqual(['add a login page'])
  })
  it('counts replies with model fallback, tools, interrupts', () => {
    expect(models(d)).toEqual(['claude-sonnet-5', 'fallback-model', 'm'])
    expect(tools(d)).toEqual(['Execute', 'Read', 'Grep'])
    expect(kinds(d, 'interrupt')).toHaveLength(1)
  })
  it('marks Task subagent sessions as not human, dedups by stem', () => {
    expect(d.sessions.map((s) => [s.id, s.human])).toEqual([
      ['u1', true],
      ['u2', false],
    ])
  })
  it('collects the cwd and never surfaces forbidden data', () => {
    expect([...ctx.agentCwds]).toEqual(['/home/me/proj'])
    expect(JSON.stringify(d)).not.toMatch(/CANARY/)
  })
})

describe('Amp adapter', () => {
  let d: AgentSourceData
  let ctx: ReturnType<typeof makeCtx>
  beforeAll(async () => {
    const home = mkdtempSync(join(tmpdir(), 'misc-amp-'))
    const thread = {
      id: 'T-1',
      created: Date.parse('2026-05-01T08:00:00Z'),
      title: CANARY,
      env: { initial: { trees: [{ displayName: 'repo', uri: 'file:///home/me/repo' }] } },
      messages: [
        {
          role: 'user',
          content: [{ type: 'text', text: 'explain this repo' }],
          meta: { sentAt: Date.parse('2026-05-01T08:00:05Z') },
        },
        {
          role: 'assistant',
          messageId: 1,
          content: [
            { type: 'text', text: 'sure' },
            { type: 'tool_use', id: 'x1', name: 'Bash', input: { cmd: CANARY } },
          ],
          usage: { model: 'claude-sonnet-5', timestamp: '2026-05-01T08:00:10Z' },
        },
        {
          role: 'user',
          content: [
            {
              type: 'tool_result',
              toolUseID: 'x1',
              run: { status: 'cancelled', result: CANARY },
            },
          ],
        },
        { role: 'assistant', messageId: 2, content: [] },
      ],
      usageLedger: { events: [{ model: 'x', note: CANARY }] },
    }
    put(join(home, '.local', 'share', 'amp', 'threads', 'T-1.json'), thread)
    // Same thread cached again under XDG_DATA_HOME: counted once.
    put(join(home, 'xdg', 'amp', 'threads', 'T-1.json'), thread)
    put(
      join(home, '.local', 'share', 'amp', 'history.jsonl'),
      jsonl([{ text: 'CANARY_HISTORY', cwd: '/x' }]),
    )
    ctx = makeCtx(home, { XDG_DATA_HOME: join(home, 'xdg') })
    d = await amp.read(ctx)
  })

  it('reads legacy threads once', () => {
    expect(d.sessions).toHaveLength(1)
    expect(texts(d)).toEqual(['explain this repo'])
    expect(models(d)).toEqual(['claude-sonnet-5', ''])
    expect(tools(d)).toEqual(['Bash'])
    expect(kinds(d, 'interrupt')).toHaveLength(1)
  })
  it('collects the cwd and never surfaces forbidden data', () => {
    expect([...ctx.agentCwds]).toEqual(['/home/me/repo'])
    expect(JSON.stringify(d)).not.toMatch(/CANARY/)
  })
})

describe('Aider adapter', () => {
  const pad = (n: number) => String(n).padStart(2, '0')
  const local = (at: number) => {
    const t = new Date(at * 1000)
    return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())} ${pad(t.getHours())}:${pad(t.getMinutes())}:${pad(t.getSeconds())}`
  }
  const t0 = Math.floor(Date.parse('2026-06-10T12:00:00Z') / 1000)
  let d: AgentSourceData
  let ctx: ReturnType<typeof makeCtx>
  let repo: string
  beforeAll(async () => {
    const home = mkdtempSync(join(tmpdir(), 'misc-aider-'))
    repo = join(home, 'code', 'repo')
    mkdirSync(join(repo, '.git'), { recursive: true })
    mkdirSync(join(repo, 'src'), { recursive: true })
    put(
      join(repo, '.aider.input.history'),
      [
        `\n# ${local(t0 + 10)}.123456`,
        '+/add src/app.py',
        `\n# ${local(t0 + 20)}.000001`,
        '+refactor the parser',
        '+and add tests',
        `\n# ${local(t0 + 30)}.5`,
        '+/ask why is this slow?',
        `\n# ${local(t0 + 40)}.5`,
        '+/run make CANARY_FORBIDDEN',
        `\n# ${local(t0 + 50)}.5`,
        '+try again',
        '',
      ].join('\n'),
    )
    put(
      join(repo, '.aider.chat.history.md'),
      [
        `\n# aider chat started at ${local(t0)}\n`,
        '> Aider v0.86.0',
        '> Main model: anthropic/claude-sonnet-4 with diff edit format, infinite output',
        '> Weak model: anthropic/claude-haiku',
        '',
        '#### /add src/app.py',
        '',
        '> Added src/app.py to the chat',
        '',
        '#### refactor the parser  ',
        '#### and add tests',
        '',
        'Here is the CANARY_REPLY refactor.',
        '',
        '> Applied edit to src/app.py',
        '',
        '#### /ask why is this slow?',
        '',
        'Because CANARY_REPLY.',
        '',
        '#### /run make CANARY_FORBIDDEN',
        '',
        '> CANARY_FORBIDDEN output',
        '',
        '#### try again',
        '',
        '> ^C KeyboardInterrupt',
        '',
      ].join('\n'),
    )
    // A file found through ctx.home as well as the repo: counted once.
    ctx = makeCtx(home, {}, [repo])
    ctx.agentCwds.add(join(repo, 'src'))
    d = await aider.read(ctx)
  })

  it('classifies slash commands', () => {
    expect(classify('/add x')).toEqual({ plan: false })
    expect(classify('/ask why')).toEqual({ text: 'why', plan: true })
    expect(classify('/architect')).toEqual({ plan: true })
    expect(classify('/code do it')).toEqual({ text: 'do it', plan: false })
    expect(classify('!ls')).toEqual({ plan: false })
    expect(classify('hello')).toEqual({ text: 'hello', plan: false })
  })
  it('reads local timestamps with the machine offset', () => {
    const [at] = localEpoch(2026, 6, 10, 12, 0, 0)
    expect(local(at)).toBe('2026-06-10 12:00:00')
  })
  it('keeps prompts with per-prompt times, drops commands', () => {
    expect(d.sessions).toHaveLength(1)
    expect(texts(d)).toEqual([
      'refactor the parser\nand add tests',
      'why is this slow?',
      'try again',
    ])
    const hs = kinds(d, 'human').map((e) => e.at)
    expect(hs).toEqual([t0 + 20, t0 + 30, t0 + 50])
    expect(d.sessions[0]!.plan).toBe(true)
  })
  it('aligns replies, models and interrupts', () => {
    expect(models(d)).toEqual(['anthropic/claude-sonnet-4', 'anthropic/claude-sonnet-4'])
    expect(kinds(d, 'reply').map((e) => e.at)).toEqual([t0 + 20, t0 + 30])
    expect(kinds(d, 'interrupt').map((e) => e.at)).toEqual([t0 + 50])
    expect(tools(d)).toEqual([])
  })
  it('never surfaces reply text or command output', () => {
    expect(JSON.stringify(d)).not.toMatch(/CANARY/)
    expect([...ctx.agentCwds]).toContain(repo)
  })
  it('honours absolute history file overrides without a chat log', async () => {
    const home = mkdtempSync(join(tmpdir(), 'misc-aider2-'))
    const f = join(home, 'hist', 'in.txt')
    put(f, `\n# ${local(t0)}.1\n+first\n\n# ${local(t0 + 9 * 3600)}.1\n+second\n`)
    const r = await aider.read(makeCtx(home, { AIDER_INPUT_HISTORY_FILE: f }))
    expect(texts(r)).toEqual(['first', 'second'])
    expect(r.sessions).toHaveLength(2)
  })
})

describe('OpenHands adapter', () => {
  let d: AgentSourceData
  let ctx: ReturnType<typeof makeCtx>
  beforeAll(async () => {
    const home = mkdtempSync(join(tmpdir(), 'misc-oh-'))
    const conv = join(home, '.openhands', 'conversations', 'abc123')
    put(join(conv, 'base_state.json'), {
      id: 'abc123',
      agent: {
        llm: { model: 'litellm_proxy/claude-sonnet-5', api_key: CANARY },
        system_prompt_filename: CANARY,
      },
      workspace: { working_dir: '/home/me/oh' },
      secret_registry: { x: CANARY },
    })
    const ev = (i: number, e: object) =>
      put(join(conv, 'events', `event-${String(i).padStart(5, '0')}-id${i}.json`), {
        id: `id${i}`,
        timestamp: `2026-07-01T10:00:0${i}.000000`,
        ...e,
      })
    ev(0, { kind: 'SystemPromptEvent', source: 'agent', system_prompt: { text: CANARY } })
    ev(1, {
      kind: 'MessageEvent',
      source: 'user',
      llm_message: { role: 'user', content: [{ type: 'text', text: 'set up CI' }] },
      extended_content: [{ type: 'text', text: CANARY }],
    })
    ev(2, {
      kind: 'ActionEvent',
      source: 'agent',
      tool_name: 'terminal',
      llm_response_id: 'r1',
      action: { command: CANARY },
      thought: [{ text: CANARY }],
    })
    ev(3, {
      kind: 'ActionEvent',
      source: 'agent',
      tool_name: 'file_editor',
      llm_response_id: 'r1',
      action: {},
    })
    ev(4, { kind: 'ObservationEvent', source: 'environment', observation: { content: CANARY } })
    ev(5, { kind: 'PauseEvent', source: 'user' })
    ev(6, {
      kind: 'MessageEvent',
      source: 'agent',
      llm_message: { role: 'assistant', content: [{ type: 'text', text: 'done' }] },
      llm_response_id: 'r2',
    })
    ctx = makeCtx(home)
    d = await openhands.read(ctx)
  })

  it('reads prompts, replies per LLM response, tools and interrupts', () => {
    expect(texts(d)).toEqual(['set up CI'])
    expect(models(d)).toEqual(['litellm_proxy/claude-sonnet-5', 'litellm_proxy/claude-sonnet-5'])
    expect(tools(d)).toEqual(['terminal', 'file_editor'])
    expect(kinds(d, 'interrupt')).toHaveLength(1)
  })
  it('collects the cwd and never surfaces forbidden data', () => {
    expect([...ctx.agentCwds]).toEqual(['/home/me/oh'])
    expect(JSON.stringify(d)).not.toMatch(/CANARY/)
  })
  it('honours OPENHANDS_CONVERSATIONS_DIR', async () => {
    const r = await openhands.read(
      makeCtx(mkdtempSync(join(tmpdir(), 'misc-oh2-')), {
        OPENHANDS_CONVERSATIONS_DIR: join(ctx.home, '.openhands', 'conversations'),
      }),
    )
    expect(texts(r)).toEqual(['set up CI'])
  })
})

describe('Augment adapter', () => {
  let d: AgentSourceData
  beforeAll(async () => {
    const home = mkdtempSync(join(tmpdir(), 'misc-aug-'))
    put(join(home, '.augment', 'sessions', 's1.json'), {
      sessionId: 's1',
      created: '2026-08-01T10:00:00Z',
      modified: '2026-08-01T10:05:00Z',
      agentState: { modelId: 'claude-sonnet-5' },
      chatHistory: [
        {
          completed: true,
          finishedAt: '2026-08-01T10:01:00Z',
          exchange: {
            request_message: 'write a script',
            model_id: 'gpt-x',
            response_nodes: [
              { type: 0, content: 'CANARY_REPLY' },
              {
                type: 5,
                tool_use: { tool_name: 'launch-process', tool_use_id: 'u1', input_json: CANARY },
              },
              { type: 7, tool_use: { tool_name: 'launch-process', tool_use_id: 'u1' } },
            ],
          },
        },
        {
          completed: false,
          finishedAt: '2026-08-01T10:02:00Z',
          exchange: {
            request_message: '',
            request_nodes: [{ type: 1, tool_result_node: { content: CANARY } }],
            response_nodes: [{ type: 0, content: 'x' }],
          },
        },
      ],
    })
    d = await augment.read(makeCtx(home))
  })

  it('reads prompts, replies, deduplicated tools and incomplete turns', () => {
    expect(texts(d)).toEqual(['write a script'])
    expect(models(d)).toEqual(['gpt-x', 'claude-sonnet-5'])
    expect(tools(d)).toEqual(['launch-process'])
    expect(kinds(d, 'interrupt')).toHaveLength(1)
    expect(JSON.stringify(d)).not.toMatch(/CANARY/)
  })
})
