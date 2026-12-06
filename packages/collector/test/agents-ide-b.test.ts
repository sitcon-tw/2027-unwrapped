import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import * as zlib from 'node:zlib'

import { beforeAll, describe, expect, it } from 'vitest'

import { antigravity } from '../src/agents/antigravity'
import { cline } from '../src/agents/cline'
import { kiloExt, migratedSessionId } from '../src/agents/kilo-ext'
import { rooCode } from '../src/agents/roo'
import type { AgentAdapter, AgentSourceData } from '../src/agents/types'
import { zed } from '../src/agents/zed'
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

function makeDb(path: string, schema: string, rows: [string, unknown[][]][]) {
  mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  db.exec(schema)
  for (const [sql, values] of rows) {
    const st = db.prepare(sql)
    for (const v of values) st.run(...v)
  }
  db.close()
}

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

const T = Date.parse('2026-04-01T10:00:00Z')
const BACKENDS = ['node', 'file'] as const

describe.each<[string, AgentAdapter]>([
  ['cline', cline],
  ['roo', rooCode],
  ['kilo-ext', kiloExt],
  ['zed', zed],
  ['antigravity', antigravity],
])('%s with no data', (_, adapter) => {
  it('returns nothing and does not warn', async () => {
    const ctx = makeCtx(mkdtempSync(join(tmpdir(), 'ideb-empty-')))
    expect(await adapter.read(ctx)).toEqual({ sessions: [], history: [] })
    expect(ctx.warnings).toEqual([])
  })
})

// ------------------------------------------------------------------------------------- Cline

function clineHome(): string {
  const home = mkdtempSync(join(tmpdir(), 'ideb-cline-'))
  const data = join(home, '.cline', 'data')
  makeDb(
    join(data, 'db', 'sessions.db'),
    `CREATE TABLE sessions(session_id TEXT PRIMARY KEY, source TEXT, pid INTEGER, started_at TEXT,
      ended_at TEXT, exit_code INTEGER, status TEXT, interactive INTEGER, provider TEXT, model TEXT,
      cwd TEXT, workspace_root TEXT, team_name TEXT, parent_session_id TEXT, parent_agent_id TEXT,
      agent_id TEXT, conversation_id TEXT, is_subagent INTEGER, prompt TEXT, metadata_json TEXT,
      messages_path TEXT, updated_at TEXT);
     CREATE TABLE secrets(token TEXT);`,
    [
      [
        `INSERT INTO sessions(session_id, source, started_at, ended_at, status, interactive, model,
          cwd, parent_session_id, is_subagent, prompt, metadata_json)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        [
          [
            's-cli',
            'cli',
            '2026-04-01T10:00:00Z',
            '2026-04-01T10:05:00Z',
            'cancelled',
            1,
            'claude-x',
            '/work/cli',
            null,
            0,
            CANARY,
            JSON.stringify({ title: CANARY, mode: 'plan', usage: { totalCost: 1 } }),
          ],
          [
            's-vs',
            'vscode',
            '2026-04-02T10:00:00Z',
            null,
            'completed',
            1,
            'gpt-y',
            '/work/vs',
            null,
            0,
            CANARY,
            null,
          ],
          [
            's-sub',
            'subagent',
            '2026-04-02T10:01:00Z',
            null,
            'completed',
            0,
            'gpt-y',
            '/work/vs',
            's-vs',
            1,
            CANARY,
            null,
          ],
        ],
      ],
      ['INSERT INTO secrets VALUES (?)', [[CANARY]]],
    ],
  )
  const msgs = (id: string, messages: object[], extra = {}) =>
    put(join(data, 'sessions', id, `${id}.messages.json`), {
      version: 1,
      sessionId: id,
      agent: 'lead',
      system_prompt: CANARY,
      messages,
      ...extra,
    })
  msgs('s-cli', [
    { id: 'm1', role: 'user', content: 'fix the cli build', ts: T },
    {
      id: 'm2',
      role: 'assistant',
      ts: T + 1000,
      modelInfo: { id: 'claude-opus-x', provider: 'anthropic' },
      content: [
        { type: 'thinking', thinking: CANARY },
        { type: 'text', text: 'ok' },
        { type: 'tool_use', id: 't1', name: 'run_commands', input: { command: CANARY } },
      ],
    },
    {
      id: 'm3',
      role: 'user',
      ts: T + 2000,
      content: [{ type: 'tool_result', tool_use_id: 't1', content: CANARY }],
    },
    { id: 'm3', role: 'user', ts: T + 2000, content: 'duplicate id' },
    { id: 'm4', role: 'user', ts: T + 3000, content: '/smol' },
    {
      id: 'm5',
      role: 'user',
      ts: T + 4000,
      content: [{ type: 'text', text: '<user_message>and the tests</user_message>' }],
    },
    { id: 'm6', role: 'assistant', ts: T + 5000, content: 'done' },
  ])
  msgs('s-vs', [
    { id: 'v1', role: 'user', content: 'vscode prompt', ts: T + 86400000 },
    {
      id: 'v2',
      role: 'assistant',
      ts: T + 86401000,
      content: [{ type: 'tool_use', id: 'x', name: 'read_files', input: { path: CANARY } }],
    },
  ])
  // teammate transcript inside the vscode session dir
  put(join(data, 'sessions', 's-vs', 'agent7__1.messages.json'), {
    agent: 'teammate',
    messages: [
      { role: 'user', content: 'teammate instructions', ts: T + 86402000 },
      {
        role: 'assistant',
        ts: T + 86403000,
        content: [{ type: 'tool_use', id: 'y', name: 'editor', input: CANARY }],
      },
    ],
  })
  msgs('s-sub', [
    { id: 'u1', role: 'user', content: 'subagent task text', ts: T + 86460000 },
    {
      id: 'u2',
      role: 'assistant',
      ts: T + 86461000,
      content: [{ type: 'tool_use', id: 'z', name: 'search_codebase', input: CANARY }],
    },
  ])
  // A session dir not in the index: read through its manifest.
  put(join(data, 'sessions', 's-dir', 's-dir.json'), {
    session_id: 's-dir',
    source: 'jetbrains',
    started_at: '2026-04-03T10:00:00Z',
    cwd: '/work/jb',
    prompt: CANARY,
    metadata: { title: CANARY },
  })
  msgs('s-dir', [{ id: 'j1', role: 'user', content: 'jetbrains prompt', ts: T + 2 * 86400000 }])

  // Legacy task folders: the same task in VS Code and ~/.cline/data/tasks.
  const legacy = (root: string) => {
    const dir = join(root, 'tasks', '1700000000000')
    put(join(dir, 'ui_messages.json'), [
      { ts: T + 10, type: 'say', say: 'task', text: 'legacy first prompt', images: [CANARY] },
      {
        ts: T + 20,
        type: 'say',
        say: 'api_req_started',
        text: JSON.stringify({ request: CANARY, tokensIn: 5, cost: 0.1 }),
      },
      { ts: T + 30, type: 'say', say: 'text', text: 'assistant words' },
      {
        ts: T + 40,
        type: 'ask',
        ask: 'tool',
        text: JSON.stringify({ tool: 'readFile', path: CANARY, content: CANARY }),
      },
      { ts: T + 45, type: 'ask', ask: 'tool', text: '{"tool":"newFileCreated"', partial: true },
      { ts: T + 50, type: 'ask', ask: 'command', text: CANARY },
      { ts: T + 55, type: 'say', say: 'command_output', text: CANARY },
      {
        ts: T + 60,
        type: 'ask',
        ask: 'use_mcp_server',
        text: JSON.stringify({ serverName: 'gh', toolName: 'search', arguments: CANARY }),
      },
      { ts: T + 70, type: 'say', say: 'user_feedback', text: 'please also do Y' },
      { ts: T + 75, type: 'say', say: 'user_feedback', text: '/newtask' },
      { ts: T + 76, type: 'ask', ask: 'resume_task', text: '' },
      {
        ts: T + 80,
        type: 'say',
        say: 'api_req_started',
        text: JSON.stringify({ request: CANARY, cancelReason: 'user_cancelled' }),
        modelInfo: { modelId: 'claude-legacy-own', providerId: 'x', mode: 'act' },
      },
      { ts: T + 90, type: 'ask', ask: 'plan_mode_respond', text: CANARY },
    ])
    put(join(dir, 'task_metadata.json'), {
      files_in_context: [{ path: CANARY }],
      model_usage: [{ ts: T, model_id: 'claude-legacy', model_provider_id: 'a', mode: 'act' }],
    })
    put(join(dir, 'api_conversation_history.json'), [{ role: 'user', content: CANARY }])
    put(join(root, 'state', 'taskHistory.json'), [
      { id: '1700000000000', task: CANARY, cwdOnTaskInitialization: '/work/legacy' },
    ])
  }
  legacy(
    join(
      home,
      'Library',
      'Application Support',
      'Code',
      'User',
      'globalStorage',
      'saoudrizwan.claude-dev',
    ),
  )
  legacy(data)
  return home
}

describe.each(BACKENDS)('Cline adapter (%s backend)', (backend) => {
  let d: AgentSourceData
  let ctx: ReturnType<typeof makeCtx>
  beforeAll(async () => {
    ctx = makeCtx(clineHome(), { UNWRAPPED_SQLITE_BACKEND: backend })
    d = await cline.read(ctx)
  })

  it('reads SDK sessions of every source and legacy tasks once', () => {
    expect(d.sessions.map((s) => s.id).sort()).toEqual(
      ['1700000000000', 's-cli', 's-dir', 's-sub', 's-vs', 's-vs/agent7__1.messages.json'].sort(),
    )
    expect(ctx.warnings).toEqual([])
  })

  it('keeps typed prompts only', () => {
    expect(texts(d)).toEqual([
      'fix the cli build',
      'and the tests',
      'jetbrains prompt',
      'vscode prompt',
      'legacy first prompt',
      'please also do Y',
    ])
  })

  it('marks subagents and teammates non-human', () => {
    const h = Object.fromEntries(d.sessions.map((s) => [s.id, s.human]))
    expect(h['s-sub']).toBe(false)
    expect(h['s-vs/agent7__1.messages.json']).toBe(false)
    expect(h['s-cli']).toBe(true)
  })

  it('counts replies with models, tools, interrupts and plan', () => {
    expect(models(d)).toEqual([
      'claude-opus-x',
      'claude-x',
      'gpt-y',
      'gpt-y',
      'gpt-y',
      'claude-legacy',
      'claude-legacy-own',
    ])
    expect(tools(d)).toEqual([
      'run_commands',
      'search_codebase',
      'read_files',
      'editor',
      'readFile',
      'execute_command',
      'mcp__gh__search',
      'plan_mode_respond',
    ])
    expect(kinds(d, 'interrupt')).toHaveLength(2)
    const plan = Object.fromEntries(d.sessions.map((s) => [s.id, s.plan]))
    expect(plan['s-cli']).toBe(true)
    expect(plan['1700000000000']).toBe(true)
    expect(plan['s-vs']).toBe(false)
  })

  it('adds cwds and never reads forbidden fields', () => {
    expect([...ctx.agentCwds].sort()).toEqual(['/work/cli', '/work/jb', '/work/legacy', '/work/vs'])
    expect(JSON.stringify(d)).not.toContain(CANARY)
  })
})

// ------------------------------------------------------------------------- Roo Code / Kilo ext

function rooTask(gs: string, id: string, opts: { parent?: string; mode?: string; first: string }) {
  const dir = join(gs, 'tasks', id)
  put(join(dir, 'ui_messages.json'), [
    { ts: T + 1, type: 'say', say: 'text', text: opts.first },
    { ts: T + 2, type: 'say', say: 'api_req_started', text: JSON.stringify({ request: CANARY }) },
    { ts: T + 3, type: 'say', say: 'text', text: 'assistant prose' },
    {
      ts: T + 4,
      type: 'ask',
      ask: 'tool',
      text: JSON.stringify({ tool: 'appliedDiff', diff: CANARY }),
    },
    { ts: T + 5, type: 'say', say: 'user_feedback', text: 'roo follow-up' },
    { ts: T + 6, type: 'say', say: 'api_req_started', text: JSON.stringify({ request: CANARY }) },
    { ts: T + 7, type: 'say', say: 'subtask_result', text: CANARY },
  ])
  put(
    join(dir, 'api_conversation_history.json'),
    JSON.stringify([
      {
        role: 'user',
        content: `${CANARY}<environment_details><model>anthropic/claude-a</model></environment_details>`,
      },
      { role: 'assistant', content: CANARY },
      {
        role: 'user',
        content: `<environment_details><model>openai/gpt-b</model></environment_details>`,
      },
    ]),
  )
  put(join(dir, 'history_item.json'), {
    id,
    task: CANARY,
    workspace: `/work/${id}`,
    mode: opts.mode ?? 'code',
    parentTaskId: opts.parent,
  })
}

describe('Roo Code adapter', () => {
  let d: AgentSourceData
  let ctx: ReturnType<typeof makeCtx>
  beforeAll(async () => {
    const home = mkdtempSync(join(tmpdir(), 'ideb-roo-'))
    const gs = (fork: string) =>
      join(home, '.config', fork, 'User', 'globalStorage', 'rooveterinaryinc.roo-cline')
    rooTask(gs('Code'), 'aaa', { first: 'roo first prompt', mode: 'architect' })
    rooTask(gs('Cursor'), 'aaa', { first: 'roo first prompt', mode: 'architect' }) // copy
    rooTask(gs('Cursor'), 'bbb', { first: 'subtask instructions', parent: 'aaa' })
    ctx = makeCtx(home)
    d = await rooCode.read(ctx)
  })

  it('reads each task once, subtasks non-human', () => {
    expect(d.sessions.map((s) => [s.id, s.human, s.plan])).toEqual([
      ['aaa', true, true],
      ['bbb', false, false],
    ])
  })

  it('keeps the first prompt and follow-ups, models from <model> tags', () => {
    expect(texts(d)).toEqual(['roo first prompt', 'roo follow-up'])
    expect(models(d)).toEqual([
      'anthropic/claude-a',
      'openai/gpt-b',
      'anthropic/claude-a',
      'openai/gpt-b',
    ])
    expect(tools(d)).toEqual(['appliedDiff', 'appliedDiff'])
    expect([...ctx.agentCwds].sort()).toEqual(['/work/aaa', '/work/bbb'])
    expect(JSON.stringify(d)).not.toContain(CANARY)
  })
})

describe.each(BACKENDS)('Kilo Code extension adapter (%s backend)', (backend) => {
  it('skips legacy tasks already imported into kilo.db', async () => {
    const home = mkdtempSync(join(tmpdir(), 'ideb-kilo-'))
    const gs = join(
      home,
      'Library',
      'Application Support',
      'Code',
      'User',
      'globalStorage',
      'kilocode.kilo-code',
    )
    rooTask(gs, 'k-old', { first: 'migrated prompt' })
    rooTask(gs, 'k-new', { first: 'kilo legacy prompt' })
    expect(migratedSessionId('k-old')).toBe(
      'ses_migrated_' + createHash('sha1').update('k-old').digest('hex').slice(0, 26),
    )
    makeDb(
      join(home, '.local', 'share', 'kilo', 'kilo.db'),
      `CREATE TABLE session(id TEXT PRIMARY KEY, title TEXT, directory TEXT);
       CREATE TABLE account(token TEXT);`,
      [
        ['INSERT INTO session VALUES (?,?,?)', [[migratedSessionId('k-old'), CANARY, '/x']]],
        ['INSERT INTO account VALUES (?)', [[CANARY]]],
      ],
    )
    const ctx = makeCtx(home, { UNWRAPPED_SQLITE_BACKEND: backend })
    const d = await kiloExt.read(ctx)
    expect(d.sessions.map((s) => s.id)).toEqual(['k-new'])
    expect(texts(d)).toEqual(['kilo legacy prompt', 'roo follow-up'])
    expect(JSON.stringify(d)).not.toContain(CANARY)
  })
})

// ------------------------------------------------------------------------------------------ Zed

const zstdCompress = (zlib as unknown as { zstdCompressSync?: (b: Buffer) => Buffer })
  .zstdCompressSync

describe.each(BACKENDS)('Zed adapter (%s backend)', (backend) => {
  let d: AgentSourceData
  let ctx: ReturnType<typeof makeCtx>
  beforeAll(async () => {
    const home = mkdtempSync(join(tmpdir(), 'ideb-zed-'))
    const thread = (messages: unknown[], extra = {}) =>
      JSON.stringify({
        version: '0.3.0',
        title: CANARY,
        detailed_summary: CANARY,
        model: { provider: 'anthropic', model: 'claude-zed' },
        profile: 'write',
        initial_project_snapshot: {
          worktree_snapshots: [{ worktree_path: '/work/zed-snap', git_state: { diff: CANARY } }],
        },
        messages,
        ...extra,
      })
    const main = thread([
      {
        User: {
          id: 'u1',
          content: [{ Text: 'zed prompt' }, { Mention: { uri: CANARY, content: CANARY } }],
        },
      },
      {
        Agent: {
          content: [
            { Thinking: { text: CANARY, signature: CANARY } },
            { Text: 'reply' },
            { ToolUse: { id: 't1', name: 'read_file', raw_input: CANARY, input: { p: CANARY } } },
            { ToolUse: { id: 't2', name: 'terminal', raw_input: CANARY, input: {} } },
          ],
          tool_results: {
            t1: {
              tool_use_id: 't1',
              tool_name: 'read_file',
              is_error: false,
              content: { Text: CANARY },
              output: CANARY,
            },
            t2: {
              tool_use_id: 't2',
              tool_name: 'terminal',
              is_error: true,
              content: { Text: 'Tool canceled by user' },
              output: null,
            },
          },
        },
      },
      'Resume',
      { User: { id: 'u2', content: [{ Mention: { uri: CANARY, content: CANARY } }] } },
      { Agent: { content: [{ Text: 'more' }], tool_results: {} } },
    ])
    const sub = thread(
      [
        { User: { id: 's1', content: [{ Text: 'subagent text' }] } },
        {
          Agent: {
            content: [{ ToolUse: { id: 'x', name: 'grep', input: CANARY } }],
            tool_results: {},
          },
        },
      ],
      { subagent_context: { parent_thread_id: 'th1', depth: 1 } },
    )
    const rows: unknown[][] = [
      [
        'th1',
        CANARY,
        '2026-05-01T12:00:00.000000+00:00',
        'zstd',
        zstdCompress!(Buffer.from(main)),
        null,
        '/work/zed\n/work/zed2',
      ],
      ['th2', CANARY, '2026-05-02T12:00:00.000000+00:00', 'json', Buffer.from(sub), 'th1', null],
    ]
    const schema = `CREATE TABLE threads (id TEXT PRIMARY KEY, summary TEXT NOT NULL,
      updated_at TEXT NOT NULL, data_type TEXT NOT NULL, data BLOB NOT NULL, parent_id TEXT,
      worktree_branch TEXT, folder_paths TEXT, folder_paths_order TEXT, created_at TEXT)`
    const insert = `INSERT INTO threads(id, summary, updated_at, data_type, data, parent_id, folder_paths)
      VALUES (?,?,?,?,?,?,?)`
    makeDb(join(home, 'Library', 'Application Support', 'Zed', 'threads', 'threads.db'), schema, [
      [insert, rows],
    ])
    // The same thread in the Linux location counts once.
    makeDb(join(home, '.local', 'share', 'zed', 'threads', 'threads.db'), schema, [
      [insert, [rows[0]!]],
    ])
    ctx = makeCtx(home, { UNWRAPPED_SQLITE_BACKEND: backend })
    d = await zed.read(ctx)
  })

  it('reads threads once, subagents non-human', () => {
    expect(d.sessions.map((s) => [s.id, s.human])).toEqual([
      ['th1', true],
      ['th2', false],
    ])
    expect(ctx.warnings).toEqual([])
  })

  it('counts typed text, replies, tools and cancels at the thread time', () => {
    expect(texts(d)).toEqual(['zed prompt'])
    expect(models(d)).toEqual(['claude-zed', 'claude-zed', 'claude-zed'])
    expect(tools(d)).toEqual(['read_file', 'terminal', 'grep'])
    expect(kinds(d, 'interrupt')).toHaveLength(1)
    const at = Date.parse('2026-05-01T12:00:00Z') / 1000
    expect(d.sessions[0]!.events.every((e) => e.at === at)).toBe(true)
  })

  it('adds cwds, never forbidden fields', () => {
    expect([...ctx.agentCwds].sort()).toEqual(['/work/zed', '/work/zed-snap', '/work/zed2'])
    expect(JSON.stringify(d)).not.toContain(CANARY)
  })
})

// ---------------------------------------------------------------------------------- Antigravity

type PbVal = number | bigint | string | Uint8Array | PbField[]
type PbField = [number, PbVal]

function varint(n: bigint): number[] {
  const out: number[] = []
  let v = BigInt.asUintN(64, n)
  do {
    let b = Number(v & 0x7fn)
    v >>= 7n
    if (v) b |= 0x80
    out.push(b)
  } while (v)
  return out
}

function pb(fields: PbField[]): Uint8Array {
  const out: number[] = []
  for (const [n, v] of fields) {
    if (typeof v === 'number' || typeof v === 'bigint') {
      out.push(...varint(BigInt(n << 3)), ...varint(BigInt(v)))
      continue
    }
    const b = typeof v === 'string' ? Buffer.from(v) : v instanceof Uint8Array ? v : pb(v)
    out.push(...varint(BigInt((n << 3) | 2)), ...varint(BigInt(b.length)), ...b)
  }
  return Uint8Array.from(out)
}

describe.each(BACKENDS)('Antigravity adapter (%s backend)', (backend) => {
  let d: AgentSourceData
  let ctx: ReturnType<typeof makeCtx>
  beforeAll(async () => {
    const home = mkdtempSync(join(tmpdir(), 'ideb-agy-'))
    const sec = Math.floor(T / 1000)
    const meta = (s: number, model?: number): PbField[] => [
      [
        1,
        [
          [1, s],
          [2, 5000],
        ],
      ],
      [3, 4],
      ...(model
        ? ([
            [
              9,
              [
                [1, model],
                [2, 100],
                [3, 50],
              ],
            ],
          ] as PbField[])
        : []),
    ]
    const user = (idx: number, s: number, txt: string): unknown[] => [
      idx,
      14,
      3,
      pb(meta(s)),
      pb([
        [1, 14],
        [4, 3],
        [
          19,
          [
            [2, txt],
            [3, [[1, txt]]],
            [12, [[1, [[1, 1533]]]]],
          ],
        ],
      ]),
    ]
    const resp = (idx: number, s: number, status: number, calls: string[]): unknown[] => [
      idx,
      15,
      status,
      pb(meta(s, 1533)),
      pb([
        [1, 15],
        [4, status],
        [5, meta(s, 1533)],
        [
          20,
          [
            [1, CANARY],
            [3, CANARY],
            ...calls.map((c, i): PbField => [
              7,
              [
                [1, `call${i}`],
                [2, c],
                [3, `{"cmd":"${CANARY}"}`],
              ],
            ]),
            [12, 2],
          ],
        ],
      ]),
    ]
    const sysStep = (idx: number, s: number, status: number): unknown[] => [
      idx,
      132,
      status,
      pb(meta(s)),
      pb([
        [1, 132],
        [114, CANARY],
      ]),
    ]
    const schema = `CREATE TABLE trajectory_meta (trajectory_id text, cascade_id text, trajectory_type integer, source integer, PRIMARY KEY (trajectory_id));
      CREATE TABLE steps (idx integer, step_type integer NOT NULL DEFAULT 0, status integer NOT NULL DEFAULT 0, has_subtrajectory numeric NOT NULL DEFAULT false, metadata blob, error_details blob, permissions blob, task_details blob, render_info blob, step_payload blob, step_format integer NOT NULL DEFAULT 0, PRIMARY KEY (idx));
      CREATE TABLE gen_metadata (idx integer, data blob, size integer NOT NULL DEFAULT 0, PRIMARY KEY (idx));
      CREATE TABLE trajectory_metadata_blob (id text DEFAULT "main", data blob, PRIMARY KEY (id));`
    const kv = (k: string, v: string): PbField => [
      20,
      [
        [1, k],
        [2, v],
      ],
    ]
    const gen = (extra: PbField[]) =>
      pb([
        [
          1,
          [
            [
              4,
              [
                [1, 1533],
                [2, 10],
                [11, 'resp-id'],
              ],
            ],
            [19, 'gemini-test-pro'],
            [21, CANARY],
            kv('cascade_id', 'x'),
            ...extra,
          ],
        ],
      ])
    const conv = (dir: string, id: string, steps: unknown[][], genExtra: PbField[], cwd: string) =>
      makeDb(join(home, '.gemini', dir, 'conversations', `${id}.db`), schema, [
        [
          'INSERT INTO steps(idx, step_type, status, metadata, step_payload) VALUES (?,?,?,?,?)',
          steps,
        ],
        ['INSERT INTO gen_metadata(idx, data) VALUES (?,?)', [[0, gen(genExtra)]]],
        [
          'INSERT INTO trajectory_metadata_blob(id, data) VALUES (?,?)',
          [
            [
              'main',
              pb([
                [1, [[1, cwd]]],
                [12, CANARY],
              ]),
            ],
          ],
        ],
      ])
    const mainSteps = [
      user(0, sec, 'antigravity prompt'),
      resp(1, sec + 1, 3, ['read_file', 'run_command']),
      sysStep(2, sec + 2, 7),
      resp(3, sec + 3, 7, []),
      user(4, sec + 10, 'second prompt'),
      resp(5, sec + 11, 3, ['finish']),
    ]
    conv('antigravity-cli', 'c-main', mainSteps, [], 'file:///work/agy%20proj')
    conv('antigravity-ide', 'c-main', mainSteps, [], 'file:///work/agy%20proj') // same id: once
    conv(
      'antigravity-cli',
      'c-sub',
      [user(0, sec + 20, 'subagent brief'), resp(1, sec + 21, 3, ['write_file'])],
      [kv('parent_cascade_id', 'c-main'), kv('subagent_type', 'helper')],
      'file:///work/agy%20proj',
    )
    ctx = makeCtx(home, { UNWRAPPED_SQLITE_BACKEND: backend })
    d = await antigravity.read(ctx)
  })

  it('reads conversations once, subagents non-human', () => {
    expect(d.sessions.map((s) => [s.id, s.human]).sort()).toEqual([
      ['c-main', true],
      ['c-sub', false],
    ])
    expect(ctx.warnings).toEqual([])
  })

  it('decodes prompts, replies, tools, interrupts and times', () => {
    expect(texts(d)).toEqual(['antigravity prompt', 'second prompt'])
    expect(models(d)).toEqual([
      'gemini-test-pro',
      'gemini-test-pro',
      'gemini-test-pro',
      'gemini-test-pro',
    ])
    expect(tools(d)).toEqual(['read_file', 'run_command', 'finish', 'write_file'])
    expect(kinds(d, 'interrupt')).toHaveLength(1)
    expect(d.sessions[0]!.events[0]!.at).toBe(Math.floor(T / 1000))
  })

  it('adds cwds, never forbidden fields', () => {
    expect([...ctx.agentCwds]).toEqual(['/work/agy proj'])
    expect(JSON.stringify(d)).not.toContain(CANARY)
  })
})
