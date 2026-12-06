import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { beforeAll, describe, expect, it } from 'vitest'

import { crush } from '../src/agents/crush'
import { goose } from '../src/agents/goose'
import { amazonQ, kiroCli as kiro } from '../src/agents/kiro'
import { migratedSessionId } from '../src/agents/kilo-ext'
import { kiloCli, opencode } from '../src/agents/opencode'
import type { AgentAdapter, AgentSession, AgentSourceData } from '../src/agents/types'
import { warp } from '../src/agents/warp'
import { AGENT } from '../src/dicts'
import type { CollectContext } from '../src/modules/types'

const require = createRequire(import.meta.url)
const { DatabaseSync } = require('node:sqlite') as typeof import('node:sqlite')

const CANARY = 'CANARY_FORBIDDEN'
const T0 = Date.UTC(2026, 5, 1, 4, 0, 0) // ms
const S0 = T0 / 1000

function db(path: string, schema: string, rows: [string, unknown[][]][]): void {
  mkdirSync(dirname(path), { recursive: true })
  const d = new DatabaseSync(path)
  d.exec(schema)
  for (const [sql, list] of rows) {
    const st = d.prepare(sql)
    for (const r of list) st.run(...(r as never[]))
  }
  d.close()
}

function file(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content)
}

const J = JSON.stringify
const jl = (xs: unknown[]) => xs.map((x) => J(x)).join('\n') + '\n'

// ---------------------------------------------------------------- opencode / Kilo fixtures

const V1_SCHEMA = `
CREATE TABLE session (id TEXT PRIMARY KEY, project_id TEXT, parent_id TEXT, slug TEXT,
  directory TEXT, title TEXT, version TEXT, time_created INTEGER, time_updated INTEGER);
CREATE TABLE message (id TEXT PRIMARY KEY, session_id TEXT, time_created INTEGER,
  time_updated INTEGER, data TEXT);
CREATE TABLE part (id TEXT PRIMARY KEY, message_id TEXT, session_id TEXT, time_created INTEGER,
  time_updated INTEGER, data TEXT);
CREATE TABLE credential (id TEXT, secret TEXT);
`
const V2_SCHEMA = `
CREATE TABLE session_v2 (id TEXT PRIMARY KEY, project_id TEXT, parent_id TEXT, directory TEXT,
  title TEXT, time_created INTEGER);
CREATE TABLE session_message (id TEXT PRIMARY KEY, session_id TEXT, type TEXT, seq INTEGER,
  time_created INTEGER, time_updated INTEGER, data TEXT);
CREATE TABLE session_part (message_id TEXT, session_id TEXT, ordinal INTEGER, type TEXT,
  call_id TEXT, time_created INTEGER, time_updated INTEGER, data TEXT);
`
const INS_S =
  'INSERT INTO session (id, parent_id, directory, title, time_created) VALUES (?,?,?,?,?)'
const INS_M = 'INSERT INTO message (id, session_id, time_created, data) VALUES (?,?,?,?)'
const INS_P = 'INSERT INTO part (id, message_id, session_id, time_created, data) VALUES (?,?,?,?,?)'

function v1Db(
  path: string,
  prefix: string,
  extra: Partial<Record<'s' | 'm' | 'p', unknown[][]>> = {},
) {
  const t = (i: number) => T0 + i * 1000
  db(path, V1_SCHEMA, [
    [
      INS_S,
      [[`ses_${prefix}`, null, `/work/${prefix}`, `${CANARY} title`, t(0)], ...(extra.s ?? [])],
    ],
    [
      INS_M,
      [
        [
          `msg_${prefix}_u`,
          `ses_${prefix}`,
          t(1),
          J({ role: 'user', time: { created: t(1) }, agent: 'build', summary: { title: CANARY } }),
        ],
        [
          `msg_${prefix}_a`,
          `ses_${prefix}`,
          t(2),
          J({
            role: 'assistant',
            time: { created: t(2) },
            modelID: `model-${prefix}`,
            providerID: 'p',
            agent: 'build',
            path: { cwd: `/work/${prefix}/sub` },
          }),
        ],
        ...(extra.m ?? []),
      ],
    ],
    [
      INS_P,
      [
        [
          `prt_${prefix}_1`,
          `msg_${prefix}_u`,
          `ses_${prefix}`,
          t(1),
          J({ type: 'text', text: `PROMPT_${prefix}` }),
        ],
        [
          `prt_${prefix}_2`,
          `msg_${prefix}_u`,
          `ses_${prefix}`,
          t(1),
          J({ type: 'text', text: `SYNTH_${prefix}`, synthetic: true }),
        ],
        [
          `prt_${prefix}_3`,
          `msg_${prefix}_a`,
          `ses_${prefix}`,
          t(2),
          J({
            type: 'tool',
            tool: 'bash',
            callID: 'c1',
            state: { status: 'completed', input: { command: CANARY }, output: CANARY },
          }),
        ],
        [
          `prt_${prefix}_4`,
          `msg_${prefix}_a`,
          `ses_${prefix}`,
          t(2),
          J({ type: 'text', text: 'assistant words' }),
        ],
        ...(extra.p ?? []),
      ],
    ],
  ])
}

function buildOpencode(home: string, envDb: string) {
  const base = join(home, '.local', 'share', 'opencode')
  const main = join(base, 'opencode.db')
  const t = (i: number) => T0 + 3600_000 + i * 1000
  // v1 tables: ses_v1 (plus a migrated copy of ses_v2a that must not count twice).
  v1Db(main, 'v1', {
    s: [
      ['ses_v2a', null, '/work/v2', 'x', t(0)],
      ['ses_v1child', 'ses_v1', '/work/v1', 'x', t(0)],
    ],
    m: [
      ['msg_v2a_u', 'ses_v2a', t(1), J({ role: 'user', time: { created: t(1) } })],
      ['msg_v1_sub', 'ses_v1', T0 + 3000, J({ role: 'user', time: { created: T0 + 3000 } })],
      [
        'msg_v1_abort',
        'ses_v1',
        T0 + 4000,
        J({
          role: 'assistant',
          time: { created: T0 + 4000 },
          modelID: 'model-v1',
          mode: 'plan',
          error: { name: 'MessageAbortedError', data: { message: CANARY } },
        }),
      ],
      ['msg_child_u', 'ses_v1child', T0 + 5000, J({ role: 'user', time: { created: T0 + 5000 } })],
      [
        'msg_child_a',
        'ses_v1child',
        T0 + 6000,
        J({ role: 'assistant', time: { created: T0 + 6000 }, modelID: 'model-child' }),
      ],
    ],
    p: [
      ['prt_v2a', 'msg_v2a_u', 'ses_v2a', t(1), J({ type: 'text', text: 'V2A_FROM_V1_TABLE' })],
      ['prt_sub1', 'msg_v1_sub', 'ses_v1', T0 + 3000, J({ type: 'text', text: 'SUBTASK_PROMPT' })],
      [
        'prt_sub2',
        'msg_v1_sub',
        'ses_v1',
        T0 + 3000,
        J({ type: 'subtask', agent: 'general', prompt: CANARY }),
      ],
      [
        'prt_child',
        'msg_child_u',
        'ses_v1child',
        T0 + 5000,
        J({ type: 'text', text: 'CHILD_PROMPT' }),
      ],
      [
        'prt_child_t',
        'msg_child_a',
        'ses_v1child',
        T0 + 6000,
        J({ type: 'tool', tool: 'read', state: { input: CANARY } }),
      ],
    ],
  })
  // v2 tables in the same file.
  const d = new DatabaseSync(main)
  d.exec(V2_SCHEMA)
  const s = d.prepare('INSERT INTO session_v2 (id, parent_id, directory, title) VALUES (?,?,?,?)')
  s.run('ses_v2a', null, '/work/v2', CANARY)
  s.run('ses_v2child', 'ses_v2a', '/work/v2', CANARY)
  const m = d.prepare(
    'INSERT INTO session_message (id, session_id, type, seq, time_created, data) VALUES (?,?,?,?,?,?)',
  )
  m.run(
    'msg_v2a_u',
    'ses_v2a',
    'user',
    1,
    t(1),
    J({ text: 'V2_PROMPT', files: [{ url: CANARY }], time: { created: t(1) } }),
  )
  m.run('m2', 'ses_v2a', 'synthetic', 2, t(2), J({ text: 'V2_SYNTHETIC' }))
  m.run('m3', 'ses_v2a', 'shell', 3, t(3), J({ command: CANARY, output: CANARY }))
  m.run(
    'm4',
    'ses_v2a',
    'assistant',
    4,
    t(4),
    J({
      agent: 'build',
      model: { id: 'claude-v2', providerID: 'anthropic' },
      time: { created: t(4) },
    }),
  )
  m.run('m5', 'ses_v2a', 'idle', 5, t(5), J({ outcome: 'interrupted', time: { created: t(5) } }))
  m.run('m6', 'ses_v2a', 'skill', 6, t(6), J({ text: 'V2_SKILL' }))
  m.run('m7', 'ses_v2child', 'user', 1, t(7), J({ text: 'V2_CHILD_PROMPT' }))
  m.run(
    'm8',
    'ses_v2child',
    'assistant',
    2,
    t(8),
    J({ agent: 'plan', model: { id: 'claude-child' } }),
  )
  const p = d.prepare(
    'INSERT INTO session_part (message_id, session_id, ordinal, type, time_created, data) VALUES (?,?,?,?,?,?)',
  )
  p.run(
    'm4',
    'ses_v2a',
    1,
    'tool',
    t(4),
    J({ type: 'tool', id: 'call_1', name: 'bash', state: { status: 'completed', input: CANARY } }),
  )
  p.run('m4', 'ses_v2a', 0, 'text', t(4), J({ type: 'text', text: 'assistant' }))
  p.run(
    'm4',
    'ses_v2a',
    2,
    'tool',
    t(4),
    J({ type: 'tool', name: 'edit', state: { output: CANARY } }),
  )
  p.run('m8', 'ses_v2child', 0, 'tool', t(8), J({ type: 'tool', name: 'grep' }))
  d.prepare('INSERT INTO credential VALUES (?, ?)').run('x', CANARY)
  d.close()
  v1Db(join(base, 'opencode-local.db'), 'local')
  v1Db(join(base, 'opencode-next.db'), 'next') // main has session_v2: must be skipped
  file(join(base, 'opencode.db-wal'), '')
  v1Db(envDb, 'env')
  // Legacy JSON storage: one new session, one already in SQLite.
  const st = join(base, 'storage')
  file(
    join(st, 'session', 'proj1', 'ses_json.json'),
    J({
      id: 'ses_json',
      projectID: 'proj1',
      directory: '/work/json',
      title: CANARY,
      time: { created: T0 },
    }),
  )
  file(
    join(st, 'session', 'proj1', 'ses_v1.json'),
    J({ id: 'ses_v1', directory: '/work/v1', title: CANARY }),
  )
  file(
    join(st, 'message', 'ses_v1', 'msg_v1_u.json'),
    J({ id: 'msg_v1_u', role: 'user', time: { created: T0 } }),
  )
  file(
    join(st, 'part', 'msg_v1_u', 'prt_a.json'),
    J({ id: 'prt_a', type: 'text', text: 'PROMPT_v1' }),
  )
  file(
    join(st, 'message', 'ses_json', 'msg_j1.json'),
    J({ id: 'msg_j1', sessionID: 'ses_json', role: 'user', time: { created: T0 + 7_200_000 } }),
  )
  file(
    join(st, 'message', 'ses_json', 'msg_j2.json'),
    J({
      id: 'msg_j2',
      sessionID: 'ses_json',
      role: 'assistant',
      modelID: 'model-json',
      time: { created: T0 + 7_201_000 },
    }),
  )
  file(
    join(st, 'part', 'msg_j1', 'prt_j1.json'),
    J({ id: 'prt_j1', type: 'text', text: 'JSON_PROMPT' }),
  )
  file(
    join(st, 'part', 'msg_j2', 'prt_j2.json'),
    J({ id: 'prt_j2', type: 'tool', tool: 'grep', state: { input: CANARY } }),
  )
}

// ---------------------------------------------------------------- Crush

function buildCrush(home: string) {
  const proj = join(home, 'code', 'crushproj')
  const dataDir = join(proj, '.crush')
  mkdirSync(dataDir, { recursive: true })
  symlinkSync(proj, join(home, 'code', 'crushlink'))
  file(
    join(home, '.local', 'share', 'crush', 'projects.json'),
    J({
      projects: [
        { path: proj, data_dir: dataDir, last_accessed: '2026-06-01T00:00:00Z' },
        {
          path: join(home, 'code', 'crushlink'),
          data_dir: join(home, 'code', 'crushlink', '.crush'),
        },
      ],
    }),
  )
  const parts = (xs: unknown[]) => J(xs)
  db(
    join(dataDir, 'crush.db'),
    `CREATE TABLE sessions (id TEXT PRIMARY KEY, parent_session_id TEXT, title TEXT, message_count INTEGER,
       created_at INTEGER, updated_at INTEGER);
     CREATE TABLE messages (id TEXT PRIMARY KEY, session_id TEXT, role TEXT, parts TEXT, model TEXT,
       created_at INTEGER, updated_at INTEGER, finished_at INTEGER, provider TEXT, is_summary_message INTEGER DEFAULT 0);
     CREATE TABLE files (id TEXT, content TEXT);`,
    [
      [
        'INSERT INTO sessions (id, parent_session_id, title) VALUES (?,?,?)',
        [
          ['s1', null, CANARY],
          ['title-s1', null, CANARY],
          ['toolu_task', 's1', CANARY],
        ],
      ],
      [
        'INSERT INTO messages (id, session_id, role, parts, model, created_at, is_summary_message) VALUES (?,?,?,?,?,?,?)',
        [
          [
            'm1',
            's1',
            'user',
            parts([
              { type: 'text', data: { text: 'CRUSH_PROMPT' } },
              { type: 'binary', data: { path: CANARY, data: CANARY } },
            ]),
            '',
            S0,
            0,
          ],
          [
            'm2',
            's1',
            'assistant',
            parts([
              { type: 'text', data: { text: 'hi' } },
              {
                type: 'tool_call',
                data: { id: 't1', name: 'bash', input: J({ command: CANARY }), finished: true },
              },
              { type: 'finish', data: { reason: 'tool_use', time: S0 + 2 } },
            ]),
            'claude-crush',
            S0 + 1,
            0,
          ],
          [
            'm3',
            's1',
            'tool',
            parts([
              { type: 'tool_result', data: { tool_call_id: 't1', name: 'bash', content: CANARY } },
            ]),
            '',
            S0 + 3,
            0,
          ],
          [
            'm4',
            's1',
            'assistant',
            parts([{ type: 'finish', data: { reason: 'canceled', time: S0 + 5 } }]),
            'claude-crush',
            S0 + 4,
            0,
          ],
          [
            'm5',
            's1',
            'user',
            parts([{ type: 'text', data: { text: 'HIDDEN_CONTINUE', hidden: true } }]),
            '',
            S0 + 6,
            0,
          ],
          [
            'm6',
            's1',
            'user',
            parts([
              { type: 'shell_command', data: { command: CANARY, output: CANARY } },
              { type: 'text', data: { text: 'SHELL_TEXT' } },
            ]),
            '',
            S0 + 7,
            0,
          ],
          [
            'm7',
            's1',
            'user',
            parts([{ type: 'text', data: { text: 'SUMMARY_PROMPT' } }]),
            '',
            S0 + 8,
            1,
          ],
          [
            'm8',
            'title-s1',
            'user',
            parts([{ type: 'text', data: { text: 'TITLE_PROMPT' } }]),
            '',
            S0 + 9,
            0,
          ],
          [
            'm9',
            'toolu_task',
            'user',
            parts([{ type: 'text', data: { text: 'TASK_PROMPT' } }]),
            '',
            S0 + 10,
            0,
          ],
          [
            'm10',
            'toolu_task',
            'assistant',
            parts([{ type: 'tool_call', data: { name: 'view', input: CANARY } }]),
            'claude-sub',
            S0 + 11,
            0,
          ],
        ],
      ],
      ['INSERT INTO files VALUES (?, ?)', [['f', CANARY]]],
    ],
  )
  return proj
}

// ---------------------------------------------------------------- Goose

function buildGoose(home: string) {
  const sdir = join(home, '.local', 'share', 'goose', 'sessions')
  db(
    join(sdir, 'sessions.db'),
    `CREATE TABLE sessions (id TEXT PRIMARY KEY, name TEXT, description TEXT, session_type TEXT,
       working_dir TEXT, created_at TIMESTAMP, parent_session_id TEXT, model_config_json TEXT, goose_mode TEXT);
     CREATE TABLE messages (id INTEGER PRIMARY KEY, message_id TEXT, session_id TEXT, role TEXT,
       content_json TEXT, created_timestamp INTEGER, timestamp TEXT, tokens INTEGER, metadata_json TEXT);`,
    [
      [
        'INSERT INTO sessions (id, name, session_type, working_dir, created_at, parent_session_id, model_config_json) VALUES (?,?,?,?,?,?,?)',
        [
          [
            '20260601_1',
            CANARY,
            'user',
            '/work/goose',
            '2026-06-01 04:00:00',
            null,
            J({ model_name: 'gpt-goose' }),
          ],
          [
            '20260601_2',
            CANARY,
            'sub_agent',
            '/work/goose',
            '2026-06-01 04:00:00',
            '20260601_1',
            null,
          ],
        ],
      ],
      [
        'INSERT INTO messages (message_id, session_id, role, content_json, created_timestamp, metadata_json) VALUES (?,?,?,?,?,?)',
        [
          [
            'g1',
            '20260601_1',
            'user',
            J([{ type: 'text', text: 'GOOSE_PROMPT' }]),
            S0,
            J({ userVisible: true, agentVisible: true }),
          ],
          [
            'g2',
            '20260601_1',
            'assistant',
            J([
              { type: 'text', text: 'ok' },
              {
                type: 'toolRequest',
                id: 'r1',
                toolCall: {
                  status: 'success',
                  value: { name: 'developer__shell', arguments: { command: CANARY } },
                },
              },
            ]),
            S0 + 1,
            J({
              inference: { provider: 'x', requestedModel: 'req', resolvedModel: 'claude-goose' },
            }),
          ],
          [
            'g3',
            '20260601_1',
            'user',
            J([
              { type: 'toolResponse', id: 'r1', toolResult: { status: 'success', value: CANARY } },
            ]),
            S0 + 2,
            J({}),
          ],
          [
            'g4',
            '20260601_1',
            'user',
            J([{ type: 'text', text: 'INVISIBLE_PROMPT' }]),
            S0 + 3,
            J({ userVisible: false }),
          ],
          [
            'g5',
            '20260601_1',
            'user',
            J([{ type: 'text', text: 'TURN_CONTEXT' }]),
            S0 + 4,
            J({ turnContext: { text: CANARY } }),
          ],
          ['g6', '20260601_1', 'assistant', J([{ type: 'text', text: 'done' }]), S0 + 5, J({})],
          [
            'g7',
            '20260601_2',
            'user',
            J([{ type: 'text', text: 'SUBAGENT_PROMPT' }]),
            S0 + 6,
            J({}),
          ],
          [
            'g8',
            '20260601_2',
            'assistant',
            J([
              {
                type: 'toolRequest',
                toolCall: { status: 'success', value: { name: 'text_editor', arguments: CANARY } },
              },
            ]),
            S0 + 7,
            J({}),
          ],
        ],
      ],
    ],
  )
  // Legacy copy of a DB session (skipped) and an older legacy-only session.
  file(
    join(sdir, '20260601_1.jsonl'),
    jl([
      { working_dir: '/work/goose' },
      { role: 'user', created: S0, content: [{ type: 'text', text: 'GOOSE_PROMPT' }] },
    ]),
  )
  file(
    join(sdir, '20250101_120000.jsonl'),
    jl([
      { working_dir: '/work/goose-legacy', description: CANARY },
      {
        id: 'l1',
        role: 'user',
        created: S0 - 86400,
        content: [{ type: 'text', text: 'GOOSE_LEGACY_PROMPT' }],
      },
      {
        id: 'l2',
        role: 'assistant',
        created: S0 - 86399,
        content: [
          {
            type: 'toolRequest',
            toolCall: {
              status: 'success',
              value: { name: 'developer__text_editor', arguments: { path: CANARY } },
            },
          },
        ],
      },
    ]),
  )
}

// ---------------------------------------------------------------- Amazon Q / Kiro

function convState(id: string, prompt: string, model: string, cwd: string) {
  return J({
    conversation_id: id,
    model_info: { model_id: 'default-model' },
    transcript: [CANARY],
    history: [
      {
        user: {
          content: { Prompt: { prompt } },
          timestamp: '2026-06-01T12:00:00+08:00',
          env_context: {
            env_state: { current_working_directory: cwd, environment_variables: [CANARY] },
          },
          additional_context: CANARY,
        },
        assistant: {
          ToolUse: {
            message_id: 'a1',
            content: 'ok',
            tool_uses: [{ id: 't1', name: 'execute_bash', args: { command: CANARY } }],
          },
        },
        request_metadata: {
          model_id: model,
          request_start_timestamp_ms: T0,
          stream_end_timestamp_ms: T0 + 1000,
          tool_use_ids_and_names: [['t1', 'execute_bash']],
        },
      },
      {
        user: {
          content: { ToolUseResults: { tool_use_results: [{ content: CANARY }] } },
          timestamp: '2026-06-01T12:00:02+08:00',
        },
        assistant: { Response: { message_id: 'a2', content: 'done' } },
        request_metadata: { request_start_timestamp_ms: T0 + 2000 },
      },
      {
        user: {
          content: {
            CancelledToolUses: {
              prompt: `${prompt}_AFTER_CANCEL`,
              tool_use_results: [{ content: CANARY }],
            },
          },
          timestamp: '2026-06-01T12:00:03+08:00',
        },
      },
      [
        {
          content: { Prompt: { prompt: `${prompt}_OLD_PAIR` } },
          timestamp: '2026-06-01T12:00:04+08:00',
        },
        { Response: { content: 'x' } },
      ],
    ],
  })
}

function buildQ(home: string) {
  db(
    join(home, 'Library', 'Application Support', 'amazon-q', 'data.sqlite3'),
    `CREATE TABLE conversations (key TEXT PRIMARY KEY, value TEXT);
     CREATE TABLE auth_kv (key TEXT, value TEXT);`,
    [
      [
        'INSERT INTO conversations VALUES (?, ?)',
        [['/work/q', convState('q-conv-1', 'Q_PROMPT', 'claude-q', '/work/q')]],
      ],
      ['INSERT INTO auth_kv VALUES (?, ?)', [['token', CANARY]]],
    ],
  )
}

function buildKiro(home: string) {
  db(
    join(home, '.local', 'share', 'kiro-cli', 'data.sqlite3'),
    `CREATE TABLE conversations_v2 (key TEXT, conversation_id TEXT, value TEXT, created_at INTEGER, updated_at INTEGER,
       PRIMARY KEY (key, conversation_id));
     CREATE TABLE auth_kv (key TEXT, value TEXT);`,
    [
      [
        'INSERT INTO conversations_v2 VALUES (?,?,?,?,?)',
        [
          [
            '/work/kiro-old',
            'kiro-conv-1',
            convState('kiro-conv-1', 'KIRO_STALE', 'claude-k', '/work/kiro-old'),
            T0,
            T0,
          ],
          [
            '/work/kiro',
            'kiro-conv-1',
            convState('kiro-conv-1', 'KIRO_PROMPT', 'claude-k', '/work/kiro'),
            T0,
            T0 + 5000,
          ],
        ],
      ],
      ['INSERT INTO auth_kv VALUES (?, ?)', [['token', CANARY]]],
    ],
  )
  const root = join(home, '.kiro', 'sessions')
  // Legacy layout.
  file(
    join(root, 'leg-1.json'),
    J({
      session_id: 'leg-1',
      cwd: '/work/kiro-leg',
      title: CANARY,
      created_at: '2026-06-02T00:00:00Z',
    }),
  )
  file(
    join(root, 'leg-1.jsonl'),
    jl([
      { kind: 'Prompt', data: { content: [{ kind: 'text', data: 'KIRO_LEGACY_PROMPT' }] } },
      {
        kind: 'AssistantMessage',
        data: {
          content: [
            { kind: 'text', data: 'x' },
            { kind: 'toolUse', data: { toolUseId: 'u', name: 'fs_read', input: { path: CANARY } } },
          ],
        },
      },
      {
        kind: 'ToolResults',
        data: { content: [{ kind: 'toolResult', data: { toolUseId: 'u', content: CANARY } }] },
      },
    ]),
  )
  // Legacy copy of the DB conversation (dedup).
  file(
    join(root, 'cli', 'kiro-conv-1.jsonl'),
    jl([{ kind: 'Prompt', data: { content: [{ kind: 'text', data: 'KIRO_DUP' }] } }]),
  )
  // Current layout with a subagent.
  const sess = join(root, 'ws1', 'sess_cur1')
  file(join(sess, 'session.json'), J({ title: CANARY, workspacePaths: ['/work/kiro-cur'] }))
  file(
    join(sess, 'messages.jsonl'),
    jl([
      {
        timestamp: '2026-06-03T00:00:00Z',
        payload: { type: 'user', content: 'KIRO_CURRENT_PROMPT' },
      },
      {
        timestamp: '2026-06-03T00:00:01Z',
        payload: { type: 'assistant', content: 'ok', reasoningModelId: 'claude-kiro-cur' },
      },
      {
        timestamp: '2026-06-03T00:00:02Z',
        payload: {
          type: 'tool_call',
          toolName: 'execute_bash',
          toolCallId: 'c',
          args: { command: CANARY },
        },
      },
      {
        timestamp: '2026-06-03T00:00:03Z',
        payload: { type: 'tool_result', toolCallId: 'c', content: CANARY },
      },
      {
        timestamp: '2026-06-03T00:00:04Z',
        payload: { type: 'sub_agent_start', subSessionId: 'sub1', prompt: CANARY },
      },
    ]),
  )
  file(
    join(sess, 'sub-executions', 'sub1.jsonl'),
    jl([
      { timestamp: '2026-06-03T00:00:05Z', payload: { type: 'user', content: 'KIRO_SUB_PROMPT' } },
      {
        timestamp: '2026-06-03T00:00:06Z',
        payload: { type: 'tool_call', toolName: 'fs_write', args: CANARY },
      },
    ]),
  )
}

// ---------------------------------------------------------------- Warp

function buildWarp(home: string) {
  db(
    join(home, '.local', 'state', 'warp-terminal', 'warp.sqlite'),
    `CREATE TABLE ai_queries (id INTEGER PRIMARY KEY, exchange_id TEXT, conversation_id TEXT, start_ts DATETIME,
       input TEXT, working_directory TEXT, output_status TEXT, model_id TEXT);
     CREATE TABLE agent_conversations (id INTEGER PRIMARY KEY, conversation_id TEXT, conversation_data TEXT,
       last_modified_at TIMESTAMP);
     CREATE TABLE blocks (id INTEGER, stylized_command TEXT);`,
    [
      [
        'INSERT INTO ai_queries (exchange_id, conversation_id, start_ts, input, working_directory, output_status, model_id) VALUES (?,?,?,?,?,?,?)',
        [
          [
            'e2',
            'w1',
            '2026-06-01 04:00:05.123',
            J([{ ActionResult: { output: CANARY } }]),
            '/work/warp',
            CANARY,
            'auto',
          ],
          [
            'e1',
            'w1',
            '2026-06-01 04:00:00',
            J([{ Query: { text: 'WARP_PROMPT', context: [{ Block: CANARY }] } }]),
            '/work/warp',
            CANARY,
            'claude-warp',
          ],
        ],
      ],
      [
        'INSERT INTO agent_conversations (conversation_id, conversation_data, last_modified_at) VALUES (?,?,?)',
        [
          [
            'w1',
            J({
              tasks: [CANARY],
              conversation_usage_metadata: {
                token_usage: [],
                tool_usage_metadata: {
                  run_command_stats: { count: 2, commands_executed: 2 },
                  grep_stats: { count: 1 },
                  read_files_stats: { count: 0 },
                  suggest_plan_stats: { count: 1 },
                },
              },
            }),
            '2026-06-01 04:10:00.000000',
          ],
        ],
      ],
      ['INSERT INTO blocks VALUES (?, ?)', [[1, CANARY]]],
    ],
  )
}

// ---------------------------------------------------------------- harness

function makeCtx(
  home: string,
  env: Record<string, string | undefined>,
  warnings: string[],
): CollectContext {
  return {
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
}

const humans = (d: AgentSourceData) =>
  d.sessions.flatMap((s) => s.events.flatMap((e) => (e.kind === 'human' ? [e.text] : [])))
const models = (d: AgentSourceData) =>
  d.sessions.flatMap((s) => s.events.flatMap((e) => (e.kind === 'reply' ? [e.model] : [])))
const tools = (d: AgentSourceData) =>
  d.sessions.flatMap((s) => s.events.flatMap((e) => (e.kind === 'tool' ? [e.name] : [])))
const kinds = (s: AgentSession | undefined) => s?.events.map((e) => e.kind) ?? []
const byId = (d: AgentSourceData, id: string) => d.sessions.find((s) => s.id === id)

let home: string
let envDb: string
let crushProj: string

beforeAll(() => {
  home = mkdtempSync(join(tmpdir(), 'unwrapped-sqlite-cli-'))
  envDb = join(home, 'elsewhere', 'custom.db')
  buildOpencode(home, envDb)
  v1Db(join(home, '.local', 'share', 'kilo', 'kilo.db'), 'kilo')
  crushProj = buildCrush(home)
  buildGoose(home)
  buildQ(home)
  buildKiro(home)
  buildWarp(home)
})

describe.each([undefined, 'file'] as const)('SQLite CLI adapters (backend %s)', (backend) => {
  const run = async (a: AgentAdapter, env: Record<string, string> = {}) => {
    const warnings: string[] = []
    const ctx = makeCtx(home, { ...env, UNWRAPPED_SQLITE_BACKEND: backend }, warnings)
    const data = await a.read(ctx)
    expect(JSON.stringify(data)).not.toContain(CANARY)
    return { data, ctx, warnings }
  }

  it('opencode: v2 + v1 + channels + env DB + legacy JSON, deduplicated', async () => {
    const { data, ctx, warnings } = await run(opencode, { OPENCODE_DB: envDb })
    expect(warnings).toEqual([])
    expect(data.sessions.every((s) => s.agent === AGENT.opencode)).toBe(true)
    expect(humans(data).sort()).toEqual(
      ['JSON_PROMPT', 'PROMPT_env', 'PROMPT_local', 'PROMPT_v1', 'V2_PROMPT'].sort(),
    )
    // ses_v2a read once, from v2.
    expect(data.sessions.filter((s) => s.id === 'ses_v2a')).toHaveLength(1)
    expect(kinds(byId(data, 'ses_v2a'))).toEqual(['human', 'reply', 'tool', 'tool', 'interrupt'])
    expect(tools({ sessions: [byId(data, 'ses_v2a')!], history: [] })).toEqual(['bash', 'edit'])
    expect(byId(data, 'ses_v2child')).toMatchObject({ human: false, plan: true })
    expect(tools({ sessions: [byId(data, 'ses_v2child')!], history: [] })).toEqual(['grep'])
    const v1 = byId(data, 'ses_v1')!
    expect(v1.plan).toBe(true)
    expect(kinds(v1)).toEqual(['human', 'reply', 'tool', 'reply', 'interrupt'])
    expect(byId(data, 'ses_v1child')).toMatchObject({ human: false })
    expect(tools({ sessions: [byId(data, 'ses_v1child')!], history: [] })).toEqual(['read'])
    expect(byId(data, 'ses_next')).toBeUndefined()
    expect(models(data)).toEqual(
      expect.arrayContaining(['claude-v2', 'model-v1', 'model-local', 'model-env', 'model-json']),
    )
    expect(tools(data).sort()).toEqual([
      'bash',
      'bash',
      'bash',
      'bash',
      'edit',
      'grep',
      'grep',
      'read',
    ])
    expect([...ctx.agentCwds]).toEqual(
      expect.arrayContaining(['/work/v2', '/work/v1', '/work/v1/sub', '/work/json', '/work/local']),
    )
    const h = byId(data, 'ses_v1')!.events[0]!
    expect(h).toMatchObject({ at: S0 + 1, offset: 480 })
  })

  it('Kilo reuses the opencode reader on kilo.db', async () => {
    const { data } = await run(kiloCli)
    expect(humans(data)).toEqual(['PROMPT_kilo'])
    expect(data.sessions.map((s) => s.agent)).toEqual([AGENT.kiloCode])
    expect(models(data)).toEqual(['model-kilo'])
    expect(tools(data)).toEqual(['bash'])
  })

  it('Kilo drops Roo tasks it imported while the Roo task folder is still there', async () => {
    const home = mkdtempSync(join(tmpdir(), 'sc42-kilo-roo-'))
    const roo = join(home, '.config', 'Code', 'User', 'globalStorage', 'rooveterinaryinc.roo-cline')
    mkdirSync(join(roo, 'tasks', 'roo-task-1'), { recursive: true })
    const imported = migratedSessionId('roo-task-1', 'roo')
    v1Db(join(home, '.local', 'share', 'kilo', 'kilo.db'), 'own', {
      s: [[imported, null, '/work/roo', 't', T0]],
      m: [[`msg_imp`, imported, T0 + 1000, J({ role: 'user', time: { created: T0 + 1000 } })]],
      p: [[`prt_imp`, `msg_imp`, imported, T0 + 1000, J({ type: 'text', text: 'FROM_ROO' })]],
    })
    const data = await kiloCli.read(makeCtx(home, {}, []))
    expect(humans(data)).toEqual(['PROMPT_own'])
  })

  it('Crush: projects.json, realpath dedup, prompts, subagents, interrupts', async () => {
    const { data, ctx } = await run(crush)
    expect(data.sessions.map((s) => s.id).sort()).toEqual(['s1', 'toolu_task'])
    expect(humans(data)).toEqual(['CRUSH_PROMPT'])
    expect(kinds(byId(data, 's1'))).toEqual(['human', 'reply', 'tool', 'reply', 'interrupt'])
    expect(byId(data, 'toolu_task')).toMatchObject({ human: false })
    expect(models(data)).toEqual(['claude-crush', 'claude-crush', 'claude-sub'])
    expect(tools(data)).toEqual(['bash', 'view'])
    expect(ctx.agentCwds.has(crushProj)).toBe(true)
    expect(byId(data, 's1')!.events[0]).toMatchObject({ at: S0, offset: 480 })
  })

  it('Goose: DB + legacy jsonl, filters, model, tool names', async () => {
    const { data, ctx } = await run(goose)
    expect(data.sessions.map((s) => s.id).sort()).toEqual([
      '20250101_120000',
      '20260601_1',
      '20260601_2',
    ])
    expect(humans(data)).toEqual(['GOOSE_PROMPT', 'GOOSE_LEGACY_PROMPT'])
    expect(models(data)).toEqual(['claude-goose', 'gpt-goose', '', ''])
    expect(tools(data)).toEqual(['shell', 'text_editor', 'text_editor'])
    expect(byId(data, '20260601_2')).toMatchObject({ human: false })
    expect([...ctx.agentCwds].sort()).toEqual(['/work/goose', '/work/goose-legacy'])
  })

  it('Amazon Q: conversations table, never the auth table', async () => {
    const { data, ctx } = await run(amazonQ)
    expect(data.sessions.map((s) => [s.id, s.agent])).toEqual([['q-conv-1', AGENT.amazonQ]])
    expect(humans(data)).toEqual(['Q_PROMPT', 'Q_PROMPT_AFTER_CANCEL', 'Q_PROMPT_OLD_PAIR'])
    expect(kinds(data.sessions[0])).toEqual([
      'human',
      'reply',
      'tool',
      'reply',
      'interrupt',
      'human',
      'human',
      'reply',
    ])
    expect(models(data)).toEqual(['claude-q', 'default-model', 'default-model'])
    expect(tools(data)).toEqual(['execute_bash'])
    expect(data.sessions[0]!.events[0]).toMatchObject({ at: S0, offset: 480 })
    expect(ctx.agentCwds.has('/work/q')).toBe(true)
  })

  it('Kiro: conversations_v2 newest row, legacy and current JSONL, dedup, subagents', async () => {
    const { data, ctx } = await run(kiro)
    expect(data.sessions.map((s) => s.id).sort()).toEqual(['cur1', 'kiro-conv-1', 'leg-1', 'sub1'])
    expect(data.sessions.every((s) => s.agent === AGENT.kiro)).toBe(true)
    expect(humans(data)).toEqual([
      'KIRO_PROMPT',
      'KIRO_PROMPT_AFTER_CANCEL',
      'KIRO_PROMPT_OLD_PAIR',
      'KIRO_LEGACY_PROMPT',
      'KIRO_CURRENT_PROMPT',
    ])
    expect(byId(data, 'sub1')).toMatchObject({ human: false })
    expect(tools(data)).toEqual(['execute_bash', 'fs_read', 'execute_bash', 'fs_write'])
    expect(models(data)).toContain('claude-kiro-cur')
    expect([...ctx.agentCwds]).toEqual(
      expect.arrayContaining(['/work/kiro', '/work/kiro-leg', '/work/kiro-cur']),
    )
    expect(ctx.agentCwds.has('/work/kiro-old')).toBe(false)
  })

  it('Warp: prompts per exchange, aggregate tool counts at last_modified_at', async () => {
    const { data, ctx } = await run(warp)
    expect(data.sessions).toHaveLength(1)
    const s = data.sessions[0]!
    expect(s).toMatchObject({ id: 'w1', agent: AGENT.warp, human: true, plan: true })
    expect(humans(data)).toEqual(['WARP_PROMPT'])
    expect(models(data)).toEqual(['claude-warp', 'auto'])
    expect(tools(data).sort()).toEqual(['grep', 'run_command', 'run_command', 'suggest_plan'])
    expect(s.events[0]).toMatchObject({ kind: 'human', at: S0, offset: 480 })
    expect(s.events.at(-1)).toMatchObject({ kind: 'tool', at: S0 + 600 })
    expect(ctx.agentCwds.has('/work/warp')).toBe(true)
  })
})

describe('missing data', () => {
  it('every adapter returns nothing and does not throw on an empty home', async () => {
    const empty = mkdtempSync(join(tmpdir(), 'unwrapped-sqlite-cli-empty-'))
    for (const a of [opencode, kiloCli, crush, goose, amazonQ, kiro, warp]) {
      const warnings: string[] = []
      const data = await a.read(
        makeCtx(empty, { OPENCODE_DB: '/nope/x.db', KILO_DB: 'k.db' }, warnings),
      )
      expect(data).toEqual({ sessions: [], history: [] })
      expect(warnings).toEqual([])
    }
  })

  it('a corrupt database warns instead of throwing', async () => {
    const h = mkdtempSync(join(tmpdir(), 'unwrapped-sqlite-cli-bad-'))
    file(join(h, '.local', 'share', 'opencode', 'opencode.db'), 'not a database'.repeat(100))
    const warnings: string[] = []
    const data = await opencode.read(makeCtx(h, {}, warnings))
    expect(data.sessions).toEqual([])
    expect(warnings).toEqual(['other: opencode sessions could not be read'])
  })
})
