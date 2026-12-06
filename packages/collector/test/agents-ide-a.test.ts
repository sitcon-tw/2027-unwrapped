import { mkdirSync, mkdtempSync, realpathSync, utimesSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { describe, expect, it } from 'vitest'

import { continueDev } from '../src/agents/continue'
import { cursorIde } from '../src/agents/cursor'
import { cursorCli, userQuery } from '../src/agents/cursor-cli'
import type { AgentAdapter, AgentSourceData } from '../src/agents/types'
import { vscodeCopilot } from '../src/agents/vscode-copilot'
import type { CollectContext } from '../src/modules/types'

const require = createRequire(import.meta.url)
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (p: string) => {
    exec(sql: string): void
    prepare(sql: string): { run(...a: unknown[]): void }
    close(): void
  }
}

const CANARY = 'CANARY_FORBIDDEN'

function put(path: string, body: string | object) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, typeof body === 'string' ? body : JSON.stringify(body))
}

const jsonl = (rows: object[]) => rows.map((r) => JSON.stringify(r)).join('\n') + '\n'

function makeCtx(home: string, env: Record<string, string> = {}) {
  const warnings: string[] = []
  const ctx: CollectContext & { warnings: string[] } = {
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
    warnings,
  }
  return ctx
}

const texts = (d: AgentSourceData) =>
  d.sessions.flatMap((s) => s.events.flatMap((e) => (e.kind === 'human' ? [e.text] : [])))
const kinds = (d: AgentSourceData, k: string) =>
  d.sessions.flatMap((s) => s.events.filter((e) => e.kind === k))
const models = (d: AgentSourceData) =>
  d.sessions.flatMap((s) => s.events.flatMap((e) => (e.kind === 'reply' ? [e.model] : [])))
const tools = (d: AgentSourceData) =>
  d.sessions.flatMap((s) => s.events.flatMap((e) => (e.kind === 'tool' ? [e.name] : [])))

const tmp = (p: string) => realpathSync(mkdtempSync(join(tmpdir(), p)))

function kvDb(path: string, table: string, rows: [string, unknown][]) {
  mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  db.exec(`CREATE TABLE ${table} (key TEXT UNIQUE ON CONFLICT REPLACE, value BLOB)`)
  db.exec(`CREATE TABLE secrets (key TEXT, value TEXT)`)
  db.prepare(`INSERT INTO secrets VALUES (?, ?)`).run('token', CANARY)
  const ins = db.prepare(`INSERT INTO ${table} (key, value) VALUES (?, ?)`)
  for (const [k, v] of rows) ins.run(k, typeof v === 'string' ? v : JSON.stringify(v))
  db.close()
}

describe.each<[string, AgentAdapter]>([
  ['vscodeCopilot', vscodeCopilot],
  ['cursorIde', cursorIde],
  ['cursorCli', cursorCli],
  ['continueDev', continueDev],
])('%s with no data', (_n, adapter) => {
  it('returns empty without throwing', async () => {
    const ctx = makeCtx(tmp('ide-a-empty-'))
    const d = await adapter.read(ctx)
    expect(d.sessions).toEqual([])
    expect(ctx.warnings).toEqual([])
  })
})

describe('vscodeCopilot', () => {
  const t0 = Date.parse('2026-03-01T10:00:00Z')
  const req = (n: number, extra: object = {}) => ({
    requestId: `req-${n}`,
    timestamp: t0 + n * 60_000,
    message: { text: `prompt ${n}`, parts: [{ text: CANARY }] },
    modelId: 'copilot/gpt-5.2',
    modeInfo: { kind: 'agent', telemetryModeId: 'agent' },
    variableData: { variables: [{ value: CANARY }] },
    response: [
      { value: `answer ${CANARY}` },
      {
        kind: 'toolInvocationSerialized',
        toolId: 'copilot_readFile',
        toolCallId: `call-${n}`,
        toolSpecificData: { command: CANARY },
        resultDetails: [CANARY],
      },
    ],
    result: {
      metadata: {
        toolCallRounds: [
          {
            response: CANARY,
            toolCalls: [{ name: 'read_file', arguments: CANARY, id: `call-${n}` }],
          },
          { response: 'done', toolCalls: [] },
        ],
        renderedUserMessage: CANARY,
      },
    },
    modelState: { value: 1, completedAt: t0 + n * 60_000 + 5000 },
    ...extra,
  })

  function setup() {
    const home = tmp('ide-a-vscode-')
    const proj = join(home, 'proj')
    mkdirSync(proj)
    const user = join(home, 'Library', 'Application Support', 'Code', 'User')
    const ws = join(user, 'workspaceStorage', 'abc')
    put(join(ws, 'workspace.json'), { folder: pathToFileURL(proj).href })
    put(
      join(ws, 'chatSessions', 's1.jsonl'),
      jsonl([
        {
          kind: 0,
          v: {
            version: 3,
            sessionId: 's1',
            creationDate: t0,
            requests: [],
            inputState: { mode: { id: 'agent', kind: 'agent' } },
          },
        },
        { kind: 2, k: ['requests'], v: [req(1)] },
        { kind: 2, k: ['requests'], v: [req(2)] },
        // truncate to 1 then push: request 2 replaced by request 3
        {
          kind: 2,
          k: ['requests'],
          v: [req(3, { modelState: { value: 2, completedAt: t0 } })],
          i: 1,
        },
        { kind: 1, k: ['requests', 0, 'result', 'metadata', 'renderedUserMessage'], v: CANARY },
        {
          kind: 2,
          k: ['requests'],
          v: [req(4, { isSystemInitiated: true, message: { text: 'synthetic' } })],
        },
        {
          kind: 2,
          k: ['requests'],
          v: [req(5, { requestSource: 'agentMerge', message: { text: 'merge' } })],
        },
        { kind: 2, k: ['requests'], v: [req(6, { message: { text: '/clear' } })] },
        { kind: 1, k: ['customTitle'], v: CANARY },
      ]),
    )
    // legacy .json copy of the migrated session: same sessionId, counted once
    put(join(ws, 'chatSessions', 's1.json'), { version: 3, sessionId: 's1', requests: [req(1)] })
    // empty-window session in a fork, legacy json, plan mode
    put(
      join(
        home,
        '.config',
        'Cursor',
        'User',
        'globalStorage',
        'emptyWindowChatSessions',
        's2.json',
      ),
      {
        version: 2,
        sessionId: 's2',
        creationDate: t0,
        requests: [
          req(7, {
            modelId: undefined,
            modeInfo: { kind: 'agent', telemetryModeId: 'custom', telemetryModeName: 'Plan' },
            isCanceled: true,
            result: {},
          }),
        ],
        inputState: {
          selectedModel: {
            identifier: 'copilot/claude-sonnet-4.5',
            metadata: { id: 'claude-sonnet-4.5' },
          },
        },
      },
    )
    return home
  }

  it('replays the mutation log and extracts counts', async () => {
    const home = setup()
    const ctx = makeCtx(home)
    const d = await vscodeCopilot.read(ctx)
    expect(d.sessions.map((s) => s.id).sort()).toEqual(['s1', 's2'])
    expect(texts(d)).toEqual(['prompt 1', 'prompt 3', 'prompt 7'])
    // two toolCallRounds per request -> two replies (the /clear request's response still counts)
    expect(models(d)).toEqual([...Array<string>(6).fill('gpt-5.2'), 'claude-sonnet-4.5'])
    expect(tools(d)).toEqual(Array(4).fill('copilot_readFile'))
    expect(kinds(d, 'interrupt')).toHaveLength(2)
    const s1 = d.sessions.find((s) => s.id === 's1')!
    const s2 = d.sessions.find((s) => s.id === 's2')!
    expect(s1.plan).toBe(false)
    expect(s2.plan).toBe(true)
    expect(s1.events[0]).toMatchObject({ kind: 'human', at: t0 / 1000 + 60 })
    expect([...ctx.agentCwds]).toEqual([join(home, 'proj')])
    expect(JSON.stringify(d)).not.toContain(CANARY)
    expect(JSON.stringify(d)).not.toContain('synthetic')
    expect(JSON.stringify(d)).not.toContain('merge')
  })
})

describe('cursorIde', () => {
  function setup() {
    const home = tmp('ide-a-cursor-')
    const proj = join(home, 'proj')
    mkdirSync(proj)
    const user = join(home, 'Library', 'Application Support', 'Cursor', 'User')
    const ms = Date.parse('2026-05-01T08:00:00Z')
    const b = (cid: string, bid: string, v: object): [string, unknown] => [
      `bubbleId:${cid}:${bid}`,
      { bubbleId: bid, ...v },
    ]
    kvDb(join(user, 'globalStorage', 'state.vscdb'), 'cursorDiskKV', [
      [
        'composerData:c1',
        {
          _v: 10,
          composerId: 'c1',
          name: `title ${CANARY}`,
          createdAt: ms,
          unifiedMode: 'plan',
          modelConfig: { modelName: 'default' },
          workspaceIdentifier: { id: 'w', uri: { fsPath: proj } },
          subComposerIds: ['c2'],
          fullConversationHeadersOnly: [
            { bubbleId: 'b1', type: 1 },
            { bubbleId: 'b2', type: 2 },
            { bubbleId: 'b3', type: 2 },
            { bubbleId: 'b4', type: 1 },
            { bubbleId: 'b5', type: 2 },
            { bubbleId: 'b1', type: 1 },
          ],
        },
      ],
      b('c1', 'b1', {
        type: 1,
        text: 'why does test X fail?',
        richText: CANARY,
        createdAt: '2026-05-01T08:01:00.000Z',
      }),
      b('c1', 'b2', {
        type: 2,
        text: `answer ${CANARY}`,
        createdAt: '2026-05-01T08:01:05.000Z',
        modelInfo: { modelName: 'claude-4.5-sonnet' },
      }),
      b('c1', 'b3', {
        type: 2,
        text: '',
        createdAt: '2026-05-01T08:01:06.000Z',
        modelInfo: { modelName: 'claude-4.5-sonnet' },
        toolFormerData: {
          name: 'read_file_v2',
          status: 'completed',
          rawArgs: CANARY,
          params: CANARY,
          result: CANARY,
        },
      }),
      b('c1', 'b4', { type: 1, text: 'now fix it' }),
      b('c1', 'b5', {
        type: 2,
        text: '',
        timingInfo: { clientRpcSendTime: ms + 600_000 },
        toolFormerData: { name: 'run_terminal_cmd', status: 'cancelled', rawArgs: CANARY },
      }),
      // orphan bubble: not in the headers
      b('c1', 'orphan', { type: 1, text: 'regenerated prompt' }),
      [
        'composerData:c2',
        {
          composerId: 'c2',
          createdAt: ms,
          fullConversationHeadersOnly: [{ bubbleId: 'x1', type: 2 }],
        },
      ],
      b('c2', 'x1', {
        type: 2,
        text: 'sub',
        createdAt: '2026-05-01T08:02:00Z',
        toolFormerData: { name: 'grep' },
      }),
      // legacy composer with inline conversation, cwd from workspaceStorage
      [
        'composerData:c3',
        {
          composerId: 'c3',
          createdAt: ms,
          conversation: [
            { type: 1, bubbleId: 'y1', text: 'old style prompt' },
            { type: 2, bubbleId: 'y2', text: 'ok', timingInfo: { clientRpcSendTime: ms + 1000 } },
          ],
        },
      ],
      ['checkpointId:c1:z', CANARY],
    ])
    const ws = join(user, 'workspaceStorage', 'h1')
    put(join(ws, 'workspace.json'), { folder: pathToFileURL(join(home, 'old')).href })
    kvDb(join(ws, 'state.vscdb'), 'ItemTable', [
      ['composer.composerData', { allComposers: [{ composerId: 'c3', name: CANARY }] }],
    ])
    return home
  }

  for (const backend of ['node', 'file']) {
    it(`reads composers and referenced bubbles (${backend} backend)`, async () => {
      const home = setup()
      const ctx = makeCtx(home, { UNWRAPPED_SQLITE_BACKEND: backend })
      const d = await cursorIde.read(ctx)
      expect(ctx.warnings).toEqual([])
      expect(d.sessions.map((s) => s.id).sort()).toEqual(['c1', 'c2', 'c3'])
      expect(texts(d)).toEqual(['why does test X fail?', 'now fix it', 'old style prompt'])
      const c1 = d.sessions.find((s) => s.id === 'c1')!
      expect(c1.plan).toBe(true)
      expect(c1.human).toBe(true)
      expect(d.sessions.find((s) => s.id === 'c2')!.human).toBe(false)
      expect(models(d)).toEqual(['claude-4.5-sonnet', 'default', '', ''])
      expect(tools(d)).toEqual(['read_file_v2', 'run_terminal_cmd', 'grep'])
      expect(kinds(d, 'interrupt')).toHaveLength(1)
      expect(c1.events[0]).toMatchObject({ at: Date.parse('2026-05-01T08:01:00Z') / 1000 })
      expect([...ctx.agentCwds].sort()).toEqual([join(home, 'old'), join(home, 'proj')])
      expect(JSON.stringify(d)).not.toContain(CANARY)
      expect(JSON.stringify(d)).not.toContain('regenerated')
    })
  }
})

describe('cursorCli', () => {
  it('reads transcripts, meta, subagents and skips IDE composers', async () => {
    const home = tmp('ide-a-cursorcli-')
    const proj = join(home, 'my_proj')
    mkdirSync(proj)
    const slug = proj.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '')
    const tdir = join(home, '.cursor', 'projects', slug, 'agent-transcripts')
    const user = (text: string) => ({
      role: 'user',
      message: { content: [{ type: 'text', text }] },
    })
    put(
      join(tdir, 'a1.jsonl'),
      jsonl([
        user(
          '<timestamp>2026-06-01T09:00:00Z</timestamp>\n<user_query>\nadd a test\n</user_query>\n<open_files>x</open_files>',
        ),
        {
          role: 'assistant',
          message: {
            content: [
              { type: 'text', text: `ok ${CANARY}` },
              { type: 'tool_use', name: 'Read', input: { path: CANARY } },
            ],
          },
        },
        {
          role: 'user',
          message: { content: [{ type: 'tool_result', toolName: 'Read', content: CANARY }] },
        },
        user('<system_reminder>injected</system_reminder>'),
        {
          role: 'assistant',
          message: {
            content: [
              { type: 'thinking', thinking: CANARY },
              { type: 'tool_use', name: 'Shell', input: CANARY },
            ],
          },
        },
        { type: 'turn_ended' },
      ]),
    )
    put(
      join(tdir, 'a1', 'subagents', 'sub1.jsonl'),
      jsonl([
        user('<user_query>delegated task</user_query>'),
        { role: 'assistant', message: { content: [{ type: 'tool_use', name: 'Grep' }] } },
      ]),
    )
    put(join(tdir, 'a2', 'a2.jsonl'), jsonl([user('<user_query>no time</user_query>')]))
    // an IDE composer's transcript: counted by the IDE reader only
    put(join(tdir, 'ide1.jsonl'), jsonl([user('<user_query>from ide</user_query>')]))
    kvDb(
      join(
        home,
        'Library',
        'Application Support',
        'Cursor',
        'User',
        'globalStorage',
        'state.vscdb',
      ),
      'cursorDiskKV',
      [['composerData:ide1', { composerId: 'ide1' }]],
    )
    const meta = Buffer.from(
      JSON.stringify({
        agentId: 'a1',
        name: CANARY,
        mode: 'plan',
        lastUsedModel: 'gpt-5',
        createdAt: Date.parse('2026-05-31T00:00:00Z'),
      }),
    ).toString('hex')
    const store = join(home, '.cursor', 'chats', 'md5', 'a1', 'store.db')
    mkdirSync(dirname(store), { recursive: true })
    const db = new DatabaseSync(store)
    db.exec(
      'CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT); CREATE TABLE blobs (id TEXT PRIMARY KEY, data BLOB)',
    )
    db.prepare('INSERT INTO meta VALUES (?, ?)').run('0', meta)
    db.prepare('INSERT INTO blobs VALUES (?, ?)').run('b', CANARY)
    db.close()
    const mtime = new Date('2026-07-01T00:00:00Z')
    utimesSync(join(tdir, 'a2', 'a2.jsonl'), mtime, mtime)

    for (const backend of ['node', 'file']) {
      const ctx = makeCtx(home, { UNWRAPPED_SQLITE_BACKEND: backend })
      const d = await cursorCli.read(ctx)
      const by = (id: string) => d.sessions.find((s) => s.id === id)!
      expect(d.sessions.map((s) => s.id).sort()).toEqual(['a1', 'a1/sub1', 'a2'])
      expect(texts(d).sort()).toEqual(['add a test', 'no time'])
      const a1 = by('a1')
      expect(a1.plan).toBe(true)
      expect(a1.events[0]).toMatchObject({
        kind: 'human',
        at: Date.parse('2026-06-01T09:00:00Z') / 1000,
      })
      expect(by('a1/sub1').human).toBe(false)
      expect(models(d)).toEqual(['gpt-5', 'gpt-5', 'gpt-5'])
      expect(tools(d).sort()).toEqual(['Grep', 'Read', 'Shell'])
      expect(by('a2').events[0]).toMatchObject({ at: mtime.getTime() / 1000 })
      expect([...ctx.agentCwds]).toEqual([proj])
      expect(JSON.stringify(d)).not.toContain(CANARY)
      expect(JSON.stringify(d)).not.toContain('injected')
      expect(JSON.stringify(d)).not.toContain('from ide')
    }
  })

  it('extracts the typed query', () => {
    expect(userQuery('<ctx>a</ctx> <user_query> hi </user_query>').text).toBe('hi')
    expect(userQuery('<ctx>a</ctx>').text).toBeUndefined()
    expect(userQuery('plain text').text).toBe('plain text')
    expect(userQuery('/clear').text).toBeUndefined()
  })
})

describe('continueDev', () => {
  it('reads sessions with the session date for every event', async () => {
    const home = tmp('ide-a-continue-')
    const root = join(home, 'cont')
    const proj = join(home, 'proj')
    const created = Date.parse('2026-04-01T12:00:00Z')
    put(join(root, 'sessions', 'sessions.json'), [
      {
        sessionId: 'k1',
        title: CANARY,
        dateCreated: String(created),
        workspaceDirectory: pathToFileURL(proj).href,
      },
    ])
    put(join(root, 'sessions', 'k1.json'), {
      sessionId: 'k1',
      title: CANARY,
      workspaceDirectory: pathToFileURL(proj).href,
      mode: 'plan',
      chatModelTitle: 'Claude Sonnet',
      history: [
        { message: { role: 'user', content: 'explain this' }, contextItems: [{ content: CANARY }] },
        {
          message: {
            role: 'assistant',
            content: CANARY,
            toolCalls: [
              { id: 't1', type: 'function', function: { name: 'read_file', arguments: CANARY } },
            ],
          },
          promptLogs: [{ modelTitle: 'gpt-4o', prompt: CANARY, completion: CANARY }],
          toolCallStates: [
            {
              toolCallId: 't1',
              status: 'canceled',
              toolCall: { arguments: CANARY },
              output: [{ content: CANARY }],
            },
          ],
        },
        { message: { role: 'tool', content: CANARY, toolCallId: 't1' } },
        {
          message: {
            role: 'user',
            content: [
              { type: 'text', text: 'and this' },
              { type: 'imageUrl', imageUrl: { url: CANARY } },
            ],
          },
        },
        { message: { role: 'assistant', content: 'x' } },
        { message: { role: 'user', content: '/share' } },
      ],
    })
    // CLI session: ISO date in the file, no index entry
    put(join(root, 'sessions', 'k2.json'), {
      sessionId: 'k2',
      dateCreated: '2026-04-02T12:00:00.000Z',
      history: [{ message: { role: 'user', content: 'cli prompt' } }],
    })
    const ctx = makeCtx(home, { CONTINUE_GLOBAL_DIR: root })
    const d = await continueDev.read(ctx)
    expect(d.sessions.map((s) => s.id)).toEqual(['k1', 'k2'])
    expect(texts(d)).toEqual(['explain this', 'and this', 'cli prompt'])
    expect(models(d)).toEqual(['gpt-4o', 'Claude Sonnet'])
    expect(tools(d)).toEqual(['read_file'])
    expect(kinds(d, 'interrupt')).toHaveLength(1)
    expect(d.sessions[0]!.plan).toBe(true)
    expect(d.sessions[0]!.events.every((e) => e.at === created / 1000)).toBe(true)
    expect(d.sessions[1]!.events[0]!.at).toBe(Date.parse('2026-04-02T12:00:00Z') / 1000)
    expect([...ctx.agentCwds]).toEqual([proj])
    expect(JSON.stringify(d)).not.toContain(CANARY)
  })
})
