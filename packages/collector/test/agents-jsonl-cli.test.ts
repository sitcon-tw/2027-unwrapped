import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { copilotCli } from '../src/agents/copilot-cli'
import { geminiCli } from '../src/agents/gemini'
import { grok } from '../src/agents/grok'
import { kimiCode } from '../src/agents/kimi'
import { qwenCode } from '../src/agents/qwen'
import type { AgentAdapter, AgentSession, AgentSourceData } from '../src/agents/types'
import { mistralVibe } from '../src/agents/vibe'
import type { CollectContext } from '../src/modules/types'

const CANARY = 'CANARY_FORBIDDEN'

function put(path: string, body: string | object) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, typeof body === 'string' ? body : JSON.stringify(body))
}

const jsonl = (rows: object[]) => rows.map((r) => JSON.stringify(r)).join('\n') + '\n'

function makeCtx(home: string, env: Record<string, string> = {}) {
  const warnings: string[] = []
  const ctx: CollectContext = {
    home,
    year: 2026,
    emails: [],
    github: null,
    nonce: 1,
    roots: [],
    excludes: [],
    modules: new Set(['agent']),
    env,
    pathDirs: [],
    warn: (k, w) => warnings.push(`${k}: ${w}`),
    agentCwds: new Set(),
    shared: { humanMessages: [], sessions: [], repoNames: new Set() },
  }
  return Object.assign(ctx, { warnings })
}

const tmp = (p: string) => mkdtempSync(join(tmpdir(), `unwrapped-${p}-`))
const humans = (d: AgentSourceData) =>
  d.sessions.flatMap((s) => s.events.flatMap((e) => (e.kind === 'human' ? [e.text] : [])))
const replies = (d: AgentSourceData) =>
  d.sessions.flatMap((s) => s.events.flatMap((e) => (e.kind === 'reply' ? [e.model] : [])))
const tools = (d: AgentSourceData) =>
  d.sessions.flatMap((s) => s.events.flatMap((e) => (e.kind === 'tool' ? [e.name] : [])))
const count = (s: AgentSession | undefined, kind: string) =>
  s?.events.filter((e) => e.kind === kind).length ?? 0

async function emptyHome(adapter: AgentAdapter) {
  const ctx = makeCtx(tmp('empty'))
  const d = await adapter.read(ctx)
  expect(d.sessions).toEqual([])
  expect(d.history).toEqual([])
  expect(ctx.warnings).toEqual([])
}

describe('Gemini CLI adapter', () => {
  const home = tmp('gemini')
  const g = join(home, 'gh', '.gemini')
  const proj = join(g, 'tmp', 'my-app')
  const ts = (m: number) => `2026-11-04T15:${String(m).padStart(2, '0')}:00.000Z`
  put(join(proj, '.project_root'), '/work/my-app\n')
  put(
    join(proj, 'chats', 'session-2026-11-04T15-00-aaaa1111.jsonl'),
    jsonl([
      { sessionId: 'sess-a', projectHash: 'x', startTime: ts(0), kind: 'main' },
      {
        id: 'u0',
        timestamp: ts(0),
        type: 'user',
        content: [{ text: '<session_context>env</session_context>' }],
      },
      { id: 'u1', timestamp: ts(1), type: 'user', content: [{ text: 'draft' }] },
      { $set: { lastUpdated: ts(1) } },
      // rewritten with the same id: the last version wins
      {
        id: 'u1',
        timestamp: ts(1),
        type: 'user',
        content: [{ text: 'fix the build @a.ts\n' + CANARY }],
        displayContent: [{ text: 'fix the build @a.ts' }],
      },
      {
        id: 'g1',
        timestamp: ts(2),
        type: 'gemini',
        content: 'ok',
        model: 'gemini-2.5-pro',
        thoughts: [{ subject: CANARY }],
        toolCalls: [
          {
            id: 't1',
            name: 'read_file',
            args: { path: CANARY },
            result: [{ text: CANARY }],
            status: 'success',
            timestamp: ts(2),
          },
          { id: 't2', name: 'enter_plan_mode', args: {}, status: 'success', timestamp: ts(2) },
        ],
      },
      {
        id: 'u2',
        timestamp: ts(3),
        type: 'user',
        content: [
          { functionResponse: { id: 't1', name: 'read_file', response: { output: CANARY } } },
        ],
      },
      { id: 'u3', timestamp: ts(4), type: 'user', content: '/stats' },
      { id: 'u4', timestamp: ts(5), type: 'user', content: 'Please continue.' },
      {
        id: 'g2',
        timestamp: ts(6),
        type: 'gemini',
        content: '',
        model: 'gemini-3.1-pro-preview',
        toolCalls: [
          {
            id: 't3',
            name: 'run_shell_command',
            args: { command: CANARY },
            status: 'cancelled',
            timestamp: ts(6),
          },
        ],
      },
      { $patch: { id: 'g2', content: CANARY } },
      { $rewindTo: 'g2' },
    ]),
  )
  // legacy .json twin of the same session: adds nothing new
  put(join(proj, 'chats', 'session-2026-11-04T15-00-aaaa1111.json'), {
    sessionId: 'sess-a',
    messages: [{ id: 'u1', timestamp: ts(1), type: 'user', content: 'fix the build @a.ts' }],
  })
  // a legacy-only session
  put(join(proj, 'chats', 'session-2026-10-01T10-00-bbbb2222.json'), {
    sessionId: 'sess-b',
    kind: 'main',
    messages: [
      {
        id: 'b1',
        timestamp: '2026-10-01T10:00:00.000Z',
        type: 'user',
        content: [{ text: 'legacy prompt' }],
      },
      {
        id: 'b2',
        timestamp: '2026-10-01T10:00:05.000Z',
        type: 'gemini',
        content: 'x',
        model: 'gemini-2.5-flash',
      },
    ],
  })
  put(
    join(proj, 'chats', 'sess-a', 'sub-1.jsonl'),
    jsonl([
      { sessionId: 'sub-1', kind: 'subagent' },
      { id: 's1', timestamp: ts(7), type: 'user', content: 'CANARY_SUBAGENT_PROMPT' },
      {
        id: 's2',
        timestamp: ts(8),
        type: 'gemini',
        model: 'gemini-2.5-flash',
        toolCalls: [{ id: 'st', name: 'grep_search', status: 'success' }],
      },
    ]),
  )
  put(
    join(proj, 'logs.json'),
    JSON.stringify([
      {
        sessionId: 'sess-a',
        messageId: 0,
        timestamp: ts(1),
        type: 'user',
        message: 'fix the build',
      },
      {
        sessionId: 'sess-a',
        messageId: 0,
        timestamp: ts(1),
        type: 'user',
        message: 'fix the build',
      },
      { sessionId: 'sess-a', messageId: 1, timestamp: ts(4), type: 'user', message: '/stats' },
      {
        sessionId: 'old',
        messageId: 0,
        timestamp: '2026-03-01T08:00:00.000Z',
        type: 'user',
        message: 'CANARY_HISTORY_TEXT',
      },
    ]),
  )
  const ctx = makeCtx(home, { GEMINI_CLI_HOME: join(home, 'gh') })
  const data = geminiCli.read(ctx)

  it('keeps typed prompts (displayContent), drops injected, tool results, slash and continue', async () => {
    const d = await data
    expect(humans(d)).toEqual(['fix the build @a.ts', 'legacy prompt'])
  })

  it('counts replies with models, tools, interrupts and plan mode; dedups twins', async () => {
    const d = await data
    expect(replies(d)).toEqual([
      'gemini-2.5-pro',
      'gemini-3.1-pro-preview',
      'gemini-2.5-flash',
      'gemini-2.5-flash',
    ])
    expect(tools(d)).toEqual(['read_file', 'enter_plan_mode', 'run_shell_command', 'grep_search'])
    const a = d.sessions.find((s) => s.id === 'sess-a')
    expect(a?.plan).toBe(true)
    expect(count(a, 'interrupt')).toBe(1)
    expect(d.sessions.find((s) => s.id === 'sub-1')?.human).toBe(false)
    expect(d.sessions.map((s) => s.id).sort()).toEqual(['sess-a', 'sess-b', 'sub-1'])
  })

  it('puts logs.json prompt timestamps (not commands) in history, deduplicated', async () => {
    const d = await data
    expect(d.history.map(([at]) => at)).toEqual([
      Date.parse(ts(1)) / 1000,
      Date.parse('2026-03-01T08:00:00.000Z') / 1000,
    ])
  })

  it('adds the cwd and never surfaces forbidden text', async () => {
    const d = await data
    expect([...ctx.agentCwds]).toEqual(['/work/my-app'])
    const all = JSON.stringify(d)
    for (const c of [CANARY, 'CANARY_SUBAGENT_PROMPT', 'CANARY_HISTORY_TEXT'])
      expect(all).not.toContain(c)
  })

  it('missing data dir → empty', () => emptyHome(geminiCli))
})

describe('Qwen Code adapter', () => {
  const home = tmp('qwen')
  const proj = join(home, '.qwen', 'projects', '-work-q')
  const base = { cwd: '/work/q', version: '0.29.5', sessionId: 'q1' }
  const t = (s: number) => `2026-11-02T08:00:${String(s).padStart(2, '0')}.000Z`
  const rows = [
    {
      ...base,
      uuid: 'r1',
      parentUuid: null,
      timestamp: t(0),
      type: 'user',
      message: { role: 'user', parts: [{ text: 'expanded @file ' + CANARY }] },
      systemPayload: { displayText: 'explain @src/a.ts', hookContext: CANARY },
      executionContext: { modelId: 'qwen3-coder-plus', approvalMode: 'default' },
    },
    {
      ...base,
      uuid: 'r2',
      timestamp: t(1),
      type: 'assistant',
      model: 'qwen3-coder-plus',
      message: {
        role: 'model',
        parts: [{ functionCall: { id: 'c1', name: 'read_file', args: { path: CANARY } } }],
      },
    },
    {
      ...base,
      uuid: 'r3',
      timestamp: t(2),
      type: 'tool_result',
      message: {
        role: 'user',
        parts: [
          { functionResponse: { id: 'c1', name: 'read_file', response: { output: CANARY } } },
        ],
      },
      toolCallResult: { status: 'success', resultDisplay: CANARY },
    },
    {
      ...base,
      uuid: 'r4',
      timestamp: t(3),
      type: 'user',
      subtype: 'notification',
      provenance: 'system',
      message: { role: 'user', parts: [{ text: 'CANARY_INJECTED' }] },
      systemPayload: { displayText: 'CANARY_INJECTED' },
    },
    {
      ...base,
      uuid: 'r5',
      timestamp: t(4),
      type: 'user',
      provenance: 'mod_prompt',
      message: { role: 'user', parts: [{ text: 'CANARY_INJECTED mod' }] },
    },
    {
      ...base,
      uuid: 'r6',
      timestamp: t(5),
      type: 'system',
      subtype: 'slash_command',
      systemPayload: { phase: 'invocation', rawCommand: '/plan' },
    },
    {
      ...base,
      uuid: 'r7',
      timestamp: t(6),
      type: 'system',
      subtype: 'session_approval_mode',
      systemPayload: { approvalMode: 'plan' },
    },
    {
      ...base,
      uuid: 'r8',
      timestamp: t(7),
      type: 'user',
      subtype: 'mid_turn_user_message',
      message: { role: 'user', parts: [{ text: 'also check b.ts' }] },
    },
    {
      ...base,
      uuid: 'r9',
      timestamp: t(8),
      type: 'assistant',
      model: 'qwen3-coder-flash',
      message: { role: 'model', parts: [{ text: 'done' }] },
    },
    {
      ...base,
      uuid: 'r10',
      timestamp: t(9),
      type: 'system',
      subtype: 'turn_result',
      systemPayload: { promptId: 'p', state: 'cancelled', cancelReason: 'user' },
    },
    {
      ...base,
      uuid: 'r11',
      timestamp: t(10),
      type: 'user',
      subtype: 'agent_message',
      message: { role: 'user', parts: [{ text: 'CANARY_INJECTED agent' }] },
    },
  ]
  put(join(proj, 'chats', 'q1.jsonl'), jsonl(rows))
  // /branch copy: same uuids, new session id
  put(
    join(proj, 'chats', 'q2.jsonl'),
    jsonl(
      rows.slice(0, 2).map((r) => ({
        ...r,
        sessionId: 'q2',
        forkedFrom: { sessionId: 'q1', messageUuid: r.uuid },
      })),
    ),
  )
  put(
    join(proj, 'subagents', 'q1', 'agent-explore-1.jsonl'),
    jsonl([
      {
        ...base,
        uuid: 's1',
        timestamp: t(20),
        type: 'user',
        isSidechain: true,
        agentId: 'explore-1',
        message: { role: 'user', parts: [{ text: 'CANARY_SUBAGENT_PROMPT' }] },
      },
      {
        ...base,
        uuid: 's2',
        timestamp: t(21),
        type: 'assistant',
        isSidechain: true,
        agentId: 'explore-1',
        model: 'qwen3-coder-plus',
        message: {
          role: 'model',
          parts: [{ functionCall: { name: 'grep_search', args: { q: CANARY } } }],
        },
      },
    ]),
  )
  const ctx = makeCtx(home)
  const data = qwenCode.read(ctx)

  it('keeps typed prompts and steering, drops system, mod, agent and tool records', async () => {
    expect(humans(await data)).toEqual(['explain @src/a.ts', 'also check b.ts'])
  })

  it('counts replies, tools, interrupts, plan; dedups fork copies; subagents non-human', async () => {
    const d = await data
    expect(replies(d)).toEqual(['qwen3-coder-plus', 'qwen3-coder-flash', 'qwen3-coder-plus'])
    expect(tools(d)).toEqual(['read_file', 'grep_search'])
    const q1 = d.sessions.find((s) => s.id === 'q1')
    expect(q1?.plan).toBe(true)
    expect(count(q1, 'interrupt')).toBe(1)
    expect(d.sessions.find((s) => s.id === 'q2')?.events).toEqual([])
    expect(d.sessions.find((s) => s.id === 'q1/agent-explore-1')?.human).toBe(false)
  })

  it('adds the cwd and never surfaces forbidden text', async () => {
    const d = await data
    expect([...ctx.agentCwds]).toEqual(['/work/q'])
    const all = JSON.stringify(d)
    for (const c of [CANARY, 'CANARY_SUBAGENT_PROMPT', 'CANARY_INJECTED'])
      expect(all).not.toContain(c)
  })

  it('missing data dir → empty', () => emptyHome(qwenCode))
})

describe('Copilot CLI adapter', () => {
  const home = tmp('copilot')
  const ss = join(home, '.copilot', 'session-state')
  const t = (s: number) => `2026-10-01T12:00:${String(s).padStart(2, '0')}.000Z`
  const events = [
    {
      id: 'e1',
      parentId: null,
      timestamp: t(0),
      type: 'session.start',
      data: {
        sessionId: 'c1',
        producer: 'copilot-agent',
        selectedModel: 'claude-sonnet-4.5',
        context: { cwd: '/work/c', branch: 'main' },
      },
    },
    {
      id: 'e2',
      parentId: 'e1',
      timestamp: t(1),
      type: 'user.message',
      data: {
        content: 'add a test',
        transformedContent: CANARY,
        agentMode: 'interactive',
        attachments: [{ path: CANARY }],
      },
    },
    {
      id: 'e3',
      timestamp: t(2),
      type: 'assistant.message',
      data: {
        messageId: 'm1',
        content: 'ok',
        model: 'claude-sonnet-4.5',
        toolRequests: [{ toolCallId: 'tc1', name: 'bash', arguments: { command: CANARY } }],
      },
    },
    {
      id: 'e4',
      timestamp: t(3),
      type: 'tool.execution_start',
      data: { toolCallId: 'tc1', toolName: 'bash', arguments: { command: CANARY } },
    },
    {
      id: 'e5',
      timestamp: t(4),
      type: 'tool.execution_complete',
      data: { toolCallId: 'tc1', result: { content: CANARY } },
    },
    { id: 'e6', timestamp: t(5), type: 'abort', data: { reason: 'user_initiated' } },
    { id: 'e7', timestamp: t(6), type: 'session.model_change', data: { newModel: 'gpt-5.2' } },
    {
      id: 'e8',
      timestamp: t(7),
      type: 'session.mode_changed',
      data: { previousMode: 'interactive', newMode: 'plan' },
    },
    { id: 'e9', timestamp: t(8), type: 'user.message', data: { content: '/model gpt-5.2' } },
    {
      id: 'e10',
      timestamp: t(9),
      type: 'user.message',
      data: { content: 'CANARY_INJECTED skill', source: 'skill-foo' },
    },
    {
      id: 'e11',
      timestamp: t(10),
      type: 'user.message',
      data: { content: 'CANARY_INJECTED auto', isAutopilotContinuation: true },
    },
    { id: 'e12', timestamp: t(11), type: 'subagent.started', data: { agentName: 'explore' } },
    {
      id: 'e13',
      timestamp: t(12),
      type: 'user.message',
      agentId: 'sub-1',
      data: { content: 'CANARY_SUBAGENT_PROMPT' },
    },
    {
      id: 'e14',
      timestamp: t(13),
      type: 'assistant.message',
      agentId: 'sub-1',
      data: { messageId: 'm2', content: 'x' },
    },
    {
      id: 'e15',
      timestamp: t(14),
      type: 'tool.execution_start',
      agentId: 'sub-1',
      data: { toolCallId: 'tc2', toolName: 'grep' },
    },
    {
      id: 'e16',
      timestamp: t(15),
      type: 'assistant.message',
      data: { messageId: 'm3', content: 'done' },
    },
    {
      id: 'e2',
      timestamp: t(1),
      type: 'user.message',
      checkpoint: true,
      data: { content: 'add a test' },
    },
  ]
  put(join(ss, 'c1', 'events.jsonl'), jsonl(events))
  // flat copy of the same session: the directory wins
  put(join(ss, 'c1.jsonl'), jsonl(events))
  // a /fork copy keeps event ids
  put(
    join(ss, 'c2', 'events.jsonl'),
    jsonl([
      { ...events[0], id: 'f1', data: { ...events[0]!.data, sessionId: 'c2' } },
      ...events.slice(1, 4),
    ]),
  )
  // VS Code's agent host runs on the CLI engine; it is not in VS Code's chatSessions, so it counts here
  put(
    join(ss, 'v1', 'events.jsonl'),
    jsonl([
      {
        id: 'v0',
        timestamp: t(0),
        type: 'session.start',
        data: { sessionId: 'v1', client_name: 'vscode-agent-host', context: { cwd: '/work/v' } },
      },
      {
        id: 'v1',
        timestamp: t(1),
        type: 'user.message',
        data: { content: 'from vscode agent host' },
      },
      {
        id: 'v2',
        timestamp: t(2),
        type: 'assistant.message',
        data: { messageId: 'vm', model: 'gpt-5.2' },
      },
    ]),
  )
  const ctx = makeCtx(home)
  const data = copilotCli.read(ctx)

  it('keeps typed prompts, drops slash, skill, autopilot and subagent prompts', async () => {
    expect(humans(await data)).toEqual(['add a test', 'from vscode agent host'])
  })

  it('counts replies with models, tools, interrupts, plan; subagent split off', async () => {
    const d = await data
    expect(replies(d)).toEqual(['claude-sonnet-4.5', 'gpt-5.2', 'gpt-5.2', 'gpt-5.2'])
    expect(tools(d)).toEqual(['bash', 'grep'])
    const c1 = d.sessions.find((s) => s.id === 'c1')
    expect(c1?.plan).toBe(true)
    expect(count(c1, 'interrupt')).toBe(1)
    const sub = d.sessions.find((s) => s.id === 'c1/sub-1')
    expect(sub?.human).toBe(false)
    expect(count(sub, 'tool')).toBe(1)
  })

  it('counts VS Code agent-host sessions and skips duplicate copies', async () => {
    const d = await data
    expect(d.sessions.map((s) => s.id).sort()).toEqual(['c1', 'c1/sub-1', 'c2', 'v1'])
    expect(d.sessions.find((s) => s.id === 'c2')?.events).toEqual([])
    expect(ctx.agentCwds.has('/work/v')).toBe(true)
  })

  it('adds the cwd and never surfaces forbidden text', async () => {
    const d = await data
    expect(ctx.agentCwds.has('/work/c')).toBe(true)
    const all = JSON.stringify(d)
    for (const c of [CANARY, 'CANARY_SUBAGENT_PROMPT', 'CANARY_INJECTED'])
      expect(all).not.toContain(c)
  })

  it('honours COPILOT_HOME', async () => {
    const d = await copilotCli.read(makeCtx(tmp('cp2'), { COPILOT_HOME: join(home, '.copilot') }))
    expect(humans(d)).toEqual(['add a test', 'from vscode agent host'])
  })

  it('missing data dir → empty', () => emptyHome(copilotCli))
})

describe('Grok Build adapter', () => {
  const home = tmp('grok')
  const sessions = join(home, '.grok', 'sessions')
  const enc = encodeURIComponent('/work/g')
  const sid = '01a1a072-0000-7000-8000-000000000001'
  const up = (n: number, ts: number, update: object, meta: object = {}) => ({
    timestamp: ts,
    timestamp_us: ts * 1e6,
    method: 'session/update',
    params: { sessionId: sid, update, _meta: { eventId: `${sid}-${n}`, ...meta } },
  })
  const T = 1793693200
  const updates = [
    up(1, T, {
      sessionUpdate: 'hook_execution',
      event_name: 'session_start',
      runs: [{ name: CANARY }],
    }),
    up(2, T + 1, {
      sessionUpdate: 'user_message_chunk',
      content: { type: 'text', text: 'refactor auth' },
      _meta: { modelId: 'grok-4.7', promptIndex: 0 },
    }),
    up(3, T + 1, {
      sessionUpdate: 'user_message_chunk',
      content: { type: 'text', text: 'and add tests' },
      _meta: { modelId: 'grok-4.7', promptIndex: 0 },
    }),
    up(4, T + 2, { sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: CANARY } }),
    up(
      5,
      T + 3,
      {
        sessionUpdate: 'tool_call',
        toolCallId: 'call-1',
        title: CANARY,
        rawInput: { target_file: CANARY },
        _meta: { 'x.ai/tool': { name: 'read_file', kind: 'read', input: { path: CANARY } } },
      },
      { promptId: 'p1' },
    ),
    up(6, T + 4, {
      sessionUpdate: 'tool_call_update',
      toolCallId: 'call-1',
      rawOutput: CANARY,
      status: 'completed',
    }),
    up(7, T + 5, {
      sessionUpdate: 'tool_call',
      toolCallId: 'call-2',
      _meta: { 'x.ai/tool': { name: 'exit_plan_mode' } },
    }),
    {
      timestamp: T + 9,
      method: '_x.ai/session/update',
      params: {
        sessionId: sid,
        update: {
          sessionUpdate: 'turn_completed',
          prompt_id: 'p1',
          stop_reason: 'cancelled',
          usage: {
            modelCalls: 3,
            modelUsage: { 'grok-4.7-build': { modelCalls: 2 }, 'grok-4.7-mini': { modelCalls: 1 } },
          },
        },
        _meta: { eventId: `${sid}-8` },
      },
    },
    up(9, T + 20, {
      sessionUpdate: 'user_message_chunk',
      content: { type: 'text', text: '/compact' },
      _meta: { promptIndex: 1 },
    }),
    up(10, T + 30, {
      sessionUpdate: 'user_message_chunk',
      content: { type: 'text', text: 'CANARY_INJECTED host' },
      _meta: { promptIndex: 2, hostTurn: true },
    }),
    up(11, T + 40, {
      sessionUpdate: 'user_message_chunk',
      content: { type: 'text', text: 'thanks' },
      _meta: { promptIndex: 3 },
    }),
  ]
  put(join(sessions, enc, sid, 'summary.json'), {
    info: { id: sid, cwd: '/work/g' },
    generated_title: CANARY,
    session_summary: CANARY,
    current_model_id: 'grok-4.7',
  })
  put(join(sessions, enc, sid, 'updates.jsonl'), jsonl(updates))
  put(
    join(sessions, enc, sid, 'chat_history.jsonl'),
    jsonl([{ type: 'user', content: [{ type: 'text', text: CANARY }], prompt_index: 0 }]),
  )
  // a fork: copied history (same event ids, turn and tool ids) plus a new prompt
  const fork = '01a1a072-0000-7000-8000-000000000002'
  put(join(sessions, enc, fork, 'summary.json'), {
    info: { id: fork, cwd: '/work/g' },
    parent_session_id: sid,
  })
  put(
    join(sessions, enc, fork, 'updates.jsonl'),
    jsonl([
      ...updates.slice(0, 8),
      {
        ...up(1, T + 100, {
          sessionUpdate: 'user_message_chunk',
          content: { type: 'text', text: 'continue in fork' },
          _meta: { promptIndex: 4 },
        }),
        params: {
          sessionId: fork,
          update: {
            sessionUpdate: 'user_message_chunk',
            content: { type: 'text', text: 'continue in fork' },
            _meta: { promptIndex: 4 },
          },
          _meta: { eventId: `${fork}-1` },
        },
      },
    ]),
  )
  put(join(sessions, enc, fork, 'plan.md'), '# plan')
  // a headless run: tools count, prompts don't
  const hl = '01a1a072-0000-7000-8000-000000000003'
  put(join(sessions, enc, hl, 'summary.json'), {
    info: { id: hl, cwd: '/work/g' },
    session_kind: 'headless',
  })
  put(
    join(sessions, enc, hl, 'updates.jsonl'),
    jsonl([
      {
        timestamp: T,
        method: 'session/update',
        params: {
          sessionId: hl,
          update: {
            sessionUpdate: 'user_message_chunk',
            content: { type: 'text', text: 'CANARY_HEADLESS_PROMPT' },
            _meta: { promptIndex: 0 },
          },
          _meta: { eventId: `${hl}-1` },
        },
      },
      {
        timestamp: T,
        method: 'session/update',
        params: {
          sessionId: hl,
          update: {
            sessionUpdate: 'tool_call',
            toolCallId: 'call-h',
            _meta: { 'x.ai/tool': { name: 'bash' } },
          },
          _meta: { eventId: `${hl}-2` },
        },
      },
    ]),
  )
  put(
    join(sessions, enc, 'prompt_history.jsonl'),
    jsonl([
      {
        timestamp: '2026-11-03T07:29:30Z',
        session_id: hl,
        prompt: 'CANARY_HEADLESS_PROMPT',
        is_bash: false,
      },
    ]),
  )
  // a non-session dir (no summary.json)
  put(join(sessions, enc, 'jobs', 'terminal', 'x.log'), 'x')
  const ctx = makeCtx(home)
  const data = grok.read(ctx)

  it('joins prompt chunks, drops slash, host turns and headless prompts; fork copies once', async () => {
    expect(humans(await data)).toEqual([
      'refactor auth\nand add tests',
      'thanks',
      'continue in fork',
    ])
  })

  it('counts replies per model call, tools, interrupts, plan and headless sessions', async () => {
    const d = await data
    expect(replies(d)).toEqual(['grok-4.7-build', 'grok-4.7-build', 'grok-4.7-mini'])
    expect(tools(d)).toEqual(['read_file', 'exit_plan_mode', 'bash'])
    const main = d.sessions.find((s) => s.id === sid)
    expect(main?.plan).toBe(true)
    expect(count(main, 'interrupt')).toBe(1)
    expect(d.sessions.find((s) => s.id === fork)?.plan).toBe(true)
    expect(d.sessions.find((s) => s.id === hl)?.human).toBe(false)
    expect(d.sessions).toHaveLength(3)
    expect(d.history).toEqual([])
  })

  it('adds the cwd and never surfaces forbidden text', async () => {
    const d = await data
    expect([...ctx.agentCwds]).toEqual(['/work/g'])
    const all = JSON.stringify(d)
    for (const c of [CANARY, 'CANARY_INJECTED', 'CANARY_HEADLESS_PROMPT'])
      expect(all).not.toContain(c)
  })

  it('missing data dir → empty', () => emptyHome(grok))
})

describe('Kimi Code adapter', () => {
  const home = tmp('kimi')
  const kc = join(home, '.kimi-code', 'sessions', 'work-k')
  const T = 1795000000000
  const meta = {
    type: 'metadata',
    protocol_version: '1.5',
    min_protocol_version: '1.5',
    created_at: T,
  }
  put(join(kc, 'session_abc', 'state.json'), { cwd: '/work/k', title: CANARY, lastPrompt: CANARY })
  put(
    join(kc, 'session_abc', 'agents', 'main', 'wire.jsonl'),
    jsonl([
      meta,
      {
        type: 'config.update',
        agentId: 'main',
        modelAlias: 'kimi-k3',
        systemPrompt: CANARY,
        environmentDisclosure: { cwd: '/work/k' },
        time: T + 1,
      },
      {
        type: 'turn.prompt',
        agentId: 'main',
        input: [{ type: 'text', text: 'write the parser' }],
        origin: 'user',
        promptId: 'p1',
        turnId: 1,
        time: T + 100,
      },
      {
        type: 'context.append_message',
        agentId: 'main',
        message: { role: 'user', content: [{ type: 'text', text: CANARY }] },
        time: T + 101,
      },
      {
        type: 'context.append_loop_event',
        agentId: 'main',
        event: { type: 'tool.call', name: 'Bash', toolCallId: 'tc1', args: { command: CANARY } },
        time: T + 200,
      },
      {
        type: 'context.append_loop_event',
        agentId: 'main',
        event: { type: 'tool.result', toolCallId: 'tc1', result: { output: CANARY } },
        time: T + 250,
      },
      {
        type: 'context.append_loop_event',
        agentId: 'main',
        event: { type: 'step.end', model: 'kimi-k3-turbo', finishReason: 'tool_calls' },
        time: T + 300,
      },
      {
        type: 'context.append_loop_event',
        agentId: 'main',
        event: { type: 'step.end', finishReason: 'stop' },
        time: T + 400,
      },
      {
        type: 'turn.prompt',
        agentId: 'main',
        input: [{ type: 'text', text: 'CANARY_INJECTED skill' }],
        origin: 'skill_activation',
        time: T + 500,
      },
      {
        type: 'turn.prompt',
        agentId: 'main',
        input: [{ type: 'text', text: '/clear' }],
        origin: 'user',
        time: T + 600,
      },
      {
        type: 'turn.steer',
        agentId: 'main',
        input: [{ type: 'text', text: 'use zod' }],
        origin: 'user',
        time: T + 700,
      },
      { type: 'plan_mode.enter', agentId: 'main', time: T + 800 },
      { type: 'turn.cancel', agentId: 'main', reason: 'user_cancelled', time: T + 900 },
    ]),
  )
  put(
    join(kc, 'session_abc', 'agents', 'sub-1', 'wire.jsonl'),
    jsonl([
      meta,
      {
        type: 'turn.prompt',
        agentId: 'sub-1',
        input: [{ type: 'text', text: 'CANARY_SUBAGENT_PROMPT' }],
        origin: 'task',
        time: T + 210,
      },
      {
        type: 'context.append_loop_event',
        agentId: 'sub-1',
        event: { type: 'tool.call', name: 'Grep', toolCallId: 'tc2' },
        time: T + 220,
      },
    ]),
  )
  // migrated from ~/.kimi: ses_<legacy uuid>
  const legacyId = '11111111-2222-4333-8444-555555555555'
  put(
    join(kc, `ses_${legacyId}`, 'agents', 'main', 'wire.jsonl'),
    jsonl([
      meta,
      {
        type: 'turn.prompt',
        agentId: 'main',
        input: [{ type: 'text', text: 'migrated prompt' }],
        origin: 'user',
        time: T - 1000,
      },
    ]),
  )
  // legacy Kimi CLI
  const share = join(home, '.kimi')
  put(join(share, 'kimi.json'), {
    work_dirs: [{ path: '/work/legacy', kaos: 'local', last_session_id: null }],
  })
  const bucket = 'd0a8a5f7c1b8d2c0e1f9c1a6b3e2d4f5' // not md5 of the path: cwd only comes from a match
  const legacyWire = (text: string) =>
    jsonl([
      { type: 'metadata', protocol_version: '1.4' },
      { timestamp: 1790000000.12, message: { type: 'TurnBegin', payload: { user_input: text } } },
      { timestamp: 1790000001, message: { type: 'StepBegin', payload: { n: 1 } } },
      {
        timestamp: 1790000001.5,
        message: {
          type: 'ToolCall',
          payload: {
            type: 'function',
            id: 'call_1',
            function: { name: 'Shell', arguments: `{"command":"${CANARY}"}` },
          },
        },
      },
      {
        timestamp: 1790000002,
        message: {
          type: 'ToolResult',
          payload: { tool_call_id: 'call_1', return_value: { output: CANARY } },
        },
      },
      { timestamp: 1790000003, message: { type: 'StatusUpdate', payload: { plan_mode: true } } },
      {
        timestamp: 1790000004,
        message: {
          type: 'SubagentEvent',
          payload: {
            agent_id: 'a1',
            event: {
              type: 'ToolCall',
              payload: { function: { name: 'ReadFile', arguments: CANARY } },
            },
          },
        },
      },
      {
        timestamp: 1790000004.5,
        message: {
          type: 'SubagentEvent',
          payload: {
            agent_id: 'a1',
            event: { type: 'TurnBegin', payload: { user_input: 'CANARY_SUBAGENT_PROMPT' } },
          },
        },
      },
      { timestamp: 1790000005, message: { type: 'StepInterrupted', payload: {} } },
      {
        timestamp: 1790000006,
        message: { type: 'TurnBegin', payload: { user_input: [{ type: 'text', text: '/help' }] } },
      },
    ])
  put(
    join(share, 'sessions', bucket, legacyId, 'wire.jsonl'),
    legacyWire('CANARY_MIGRATED_DUPLICATE'),
  )
  put(
    join(share, 'sessions', bucket, 'aaaaaaaa-0000-4000-8000-000000000000', 'wire.jsonl'),
    legacyWire('legacy prompt'),
  )
  const ctx = makeCtx(home)
  const data = kimiCode.read(ctx)

  it('keeps user-origin prompts and steering, drops other origins, slash and migrated copies', async () => {
    expect(humans(await data)).toEqual([
      'migrated prompt', // ses_… sorts before session_…
      'write the parser',
      'use zod',
      'legacy prompt',
    ])
  })

  it('counts replies with models, tools, interrupts, plan; subagents non-human', async () => {
    const d = await data
    expect(replies(d)).toEqual(['kimi-k3-turbo', 'kimi-k3', ''])
    expect(tools(d)).toEqual(['Bash', 'Grep', 'Shell', 'ReadFile'])
    const main = d.sessions.find((s) => s.id === 'session_abc')
    expect(main?.plan).toBe(true)
    expect(count(main, 'interrupt')).toBe(1)
    expect(d.sessions.find((s) => s.id === 'session_abc/sub-1')?.human).toBe(false)
    const legacy = d.sessions.find((s) => s.id === 'aaaaaaaa-0000-4000-8000-000000000000')
    expect(legacy?.plan).toBe(true)
    expect(count(legacy, 'interrupt')).toBe(1)
    expect(
      d.sessions.find((s) => s.id === 'aaaaaaaa-0000-4000-8000-000000000000/subagents')?.human,
    ).toBe(false)
  })

  it('adds the cwd and never surfaces forbidden text', async () => {
    const d = await data
    expect([...ctx.agentCwds]).toEqual(['/work/k'])
    const all = JSON.stringify(d)
    for (const c of [
      CANARY,
      'CANARY_SUBAGENT_PROMPT',
      'CANARY_INJECTED',
      'CANARY_MIGRATED_DUPLICATE',
    ])
      expect(all).not.toContain(c)
  })

  it('missing data dir → empty', () => emptyHome(kimiCode))
})

describe('Mistral Vibe adapter', () => {
  const home = tmp('vibe')
  const vh = join(home, 'vh')
  const logs = join(vh, 'logs', 'session')
  const legacyDir = join(logs, 'session_20260901_100000_aaaa')
  put(join(legacyDir, 'meta.json'), {
    session_id: 'v-legacy',
    parent_session_id: null,
    start_time: '2026-09-01T10:00:00+02:00',
    end_time: '2026-09-01T10:00:30+02:00',
    model: 'devstral-medium',
    environment: { working_directory: '/work/v' },
    title: CANARY,
    stats: { steps: 2 },
  })
  put(
    join(legacyDir, 'messages.jsonl'),
    jsonl([
      { role: 'system', content: CANARY },
      { role: 'user', content: 'CANARY_INJECTED context', injected: true, message_id: 'm0' },
      { role: 'user', content: 'rename the module', message_id: 'm1' },
      {
        role: 'assistant',
        content: 'ok',
        reasoning_content: CANARY,
        tool_calls: [
          { id: 't1', function: { name: 'bash', arguments: `{"command":"${CANARY}"}` } },
        ],
        message_id: 'm2',
      },
      { role: 'tool', name: 'bash', tool_call_id: 't1', content: CANARY, message_id: 'm3' },
      { role: 'user', content: '/status', message_id: 'm4' },
    ]),
  )
  // continuation repeats the parent's history
  const contDir = join(logs, 'session_20260901_110000_bbbb')
  put(join(contDir, 'meta.json'), {
    session_id: 'v-cont',
    parent_session_id: 'v-legacy',
    start_time: '2026-09-01T11:00:00Z',
    end_time: '2026-09-01T11:00:10Z',
    config: { active_model: 'devstral-small' },
  })
  put(
    join(contDir, 'messages.jsonl'),
    jsonl([
      { role: 'user', content: 'rename the module', message_id: 'm1' },
      { role: 'user', content: 'now the tests', message_id: 'm5' },
      { role: 'assistant', content: 'done', message_id: 'm6' },
    ]),
  )

  // unified store
  const u = join(logs, 'unified', 'u-1')
  const T = 1796000000000
  const chunk = '0'.repeat(64)
  put(join(u, 'CURRENT'), {
    generation: '0000000000000002',
    store_format: 'mistral.vibe.unified-session-store/v1',
    store_format_minor: 1,
    manifest_sha256: 'x',
  })
  put(join(u, 'generations', '0000000000000002', 'manifest.json'), {
    projection_state: { chunks: [chunk] },
    recovery_journal_segment: { path: 'journal/0000000000000005.jsonl', first_sequence: 5 },
  })
  put(join(u, 'generations', '0000000000000002', 'runtime-state.json'), {
    identity: { kind: 'main' },
    session_metadata: { active_model: 'mistral-medium-3', cwd: '/work/u' },
  })
  put(join(u, 'chunks', `${chunk}.json`), [
    {
      type: 'message',
      role: 'user',
      id: 'e1',
      turnId: 't1',
      content: [{ type: 'text', text: 'expanded ' + CANARY }],
      userDisplayContent: { content: [{ type: 'text', text: 'review @a.py' }] },
      createdAt: T,
    },
    { type: 'reasoning', id: 'e2', turnId: 't1', text: CANARY, createdAt: T + 1 },
    {
      type: 'effect',
      id: 'e3',
      turnId: 't1',
      detail: { kind: 'tool', toolName: 'read_file', input: { path: CANARY } },
      state: { status: 'completed', output: { content: CANARY } },
      createdAt: T + 2,
    },
    {
      type: 'message',
      role: 'assistant',
      id: 'e4',
      turnId: 't1',
      content: [{ type: 'text', text: 'looks fine' }],
      createdAt: T + 3,
    },
  ])
  put(
    join(u, 'journal', '0000000000000005.jsonl'),
    jsonl([
      {
        recovery_journal_record_version: 1,
        sequence: 5,
        type: 'projection_delta',
        payload: {
          delta: [
            {
              op: 'append_entry',
              entry: {
                type: 'message',
                role: 'user',
                id: 'e5',
                turnId: 't2',
                content: [{ type: 'text', text: 'draft' }],
                createdAt: T + 10,
              },
            },
          ],
        },
      },
      {
        recovery_journal_record_version: 1,
        sequence: 6,
        type: 'projection_delta',
        payload: {
          delta: [
            {
              op: 'replace_entry',
              id: 'e5',
              entry: {
                type: 'message',
                role: 'user',
                id: 'e5',
                turnId: 't2',
                content: [{ type: 'text', text: 'add type hints' }],
                createdAt: T + 10,
              },
            },
          ],
        },
      },
      {
        recovery_journal_record_version: 1,
        sequence: 7,
        type: 'projection_delta',
        payload: {
          delta: [
            {
              op: 'append_entry',
              entry: {
                type: 'effect',
                id: 'e6',
                turnId: 't2',
                detail: { toolName: 'bash', input: { command: CANARY } },
                state: { status: 'cancelled' },
                createdAt: T + 11,
              },
            },
            { op: 'append_entry', entry: { type: 'notice', id: 'e7', createdAt: T + 12 } },
            { op: 'remove_entry', id: 'e7' },
          ],
        },
      },
    ]),
  )
  // a subagent session
  const sub = join(logs, 'unified', 'u-sub')
  put(join(sub, 'CURRENT'), {
    generation: '1',
    store_format: 'mistral.vibe.unified-session-store/v1',
    store_format_minor: 1,
  })
  put(join(sub, 'generations', '1', 'manifest.json'), { projection_state: { chunks: null } })
  put(join(sub, 'generations', '1', 'runtime-state.json'), {
    identity: { kind: 'subagent', parent_session_id: 'u-1' },
    session_metadata: { active_model: 'mistral-small' },
  })
  put(join(sub, 'generations', '1', 'projection-state.json'), {
    snapshot: {
      session: { title: CANARY },
      history: {
        entries: [
          {
            type: 'message',
            role: 'user',
            id: 's1',
            content: [{ type: 'text', text: 'CANARY_SUBAGENT_PROMPT' }],
            createdAt: T + 20,
          },
          {
            type: 'effect',
            id: 's2',
            detail: { toolName: 'grep' },
            state: { status: 'completed' },
            createdAt: T + 21,
          },
        ],
      },
    },
  })
  const ctx = makeCtx(home, { VIBE_HOME: vh })
  const data = mistralVibe.read(ctx)

  it('keeps typed prompts, drops injected, slash, subagent and continued copies', async () => {
    expect(humans(await data)).toEqual([
      'review @a.py',
      'add type hints',
      'rename the module',
      'now the tests',
    ])
  })

  it('counts replies with models, tools and interrupts', async () => {
    const d = await data
    expect(replies(d)).toEqual(['mistral-medium-3', 'devstral-medium', 'devstral-small'])
    expect(tools(d)).toEqual(['read_file', 'bash', 'grep', 'bash'])
    expect(
      count(
        d.sessions.find((s) => s.id === 'u-1'),
        'interrupt',
      ),
    ).toBe(1)
    expect(d.sessions.find((s) => s.id === 'u-sub')?.human).toBe(false)
  })

  it('spreads legacy events between start and end time with the logged offset', async () => {
    const d = await data
    const s = d.sessions.find((x) => x.id === 'v-legacy')!
    const start = Date.parse('2026-09-01T10:00:00+02:00') / 1000
    expect(s.events[0]).toMatchObject({ kind: 'human', at: start + 12, offset: 120 })
    expect(s.events.every((e) => e.at >= start && e.at <= start + 30)).toBe(true)
  })

  it('adds the cwd and never surfaces forbidden text', async () => {
    const d = await data
    expect([...ctx.agentCwds].sort()).toEqual(['/work/u', '/work/v'])
    const all = JSON.stringify(d)
    for (const c of [CANARY, 'CANARY_SUBAGENT_PROMPT', 'CANARY_INJECTED'])
      expect(all).not.toContain(c)
  })

  it('missing data dir → empty', () => emptyHome(mistralVibe))
})
