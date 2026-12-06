// D3-style fuzz homes (docs/security/D3-report.md, D3-3), adapted from the audit's
// evidence/D3/fuzz/collector-fuzz.test.ts. Each random home plants canaries everywhere the
// collector reads: OS account, hostname, repos, owners, branches, file names and contents, commit
// messages and keys, Claude Code and Codex messages, paths, emails, URLs, code, custom tool and
// model names, tool results, shell commands, arguments, env secrets, ssh hosts, script names and
// aliases. All five modules run, then the fake agent and finalize. No canary may appear in the
// string, sc42.txt or the decoded payload, and the payload may hold no free text at all.
//
// SC42_FUZZ_N sets the number of homes (default 6; the audit ran 40).

import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { decodeSync } from '@unwrapped/codec/node'
import { describe, expect, it } from 'vitest'

import { runCollect } from '../src/collect'
import { runFinalize } from '../src/finalize'
import { runFakeAgent } from '../src/semantic/fake-agent'
import { freeTextViolations, withoutQuotes } from './payload-text'

const ITERATIONS = Number(process.env.SC42_FUZZ_N ?? 6)

function rng(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 2 ** 32
  }
}

interface Canary {
  kind: string
  value: string
}

function gitc(cwd: string, args: string[], env: Record<string, string> = {}) {
  execFileSync('git', ['-c', 'commit.gpgsign=false', '-c', 'init.defaultBranch=main', ...args], {
    cwd,
    env: {
      ...process.env,
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_TERMINAL_PROMPT: '0',
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
}

function jsonl(path: string, recs: object[]) {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, recs.map((r) => JSON.stringify(r)).join('\n') + '\n')
}

const COMMON_CMDS = [
  'git',
  'ls',
  'cd',
  'npm',
  'pnpm',
  'vim',
  'cargo',
  'docker',
  'python',
  'make',
  'cat',
  'grep',
  'ssh',
  'kubectl',
  'curl',
]
const REAL_TOOLS = ['Read', 'Edit', 'Bash', 'Grep', 'Glob', 'Write']
const MSGS = [
  '為什麼這裡會 race？',
  '還是壞的啊，你說修好了',
  '你確定嗎？',
  '不要用 Redux，改成 Zustand 可以嗎？',
  '太慢了',
  '講重點就好',
  'fix the test please',
  'why does this fail?',
]

export function makeFuzzHome(seed: number): { home: string; email: string; canaries: Canary[] } {
  const r = rng(seed)
  const pick = <T>(xs: T[]) => xs[Math.floor(r() * xs.length)]!
  const word = (n = 7) =>
    'qz' +
    Array.from({ length: n }, () => 'abcdefghijkmnopqrstuvwxyz'[Math.floor(r() * 25)]).join('')
  const alnum = (n: number) =>
    Array.from(
      { length: n },
      () => 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'[Math.floor(r() * 56)],
    ).join('')
  const canaries: Canary[] = []
  const C = (kind: string, value: string) => (canaries.push({ kind, value }), value)

  const user = C('os-user', word())
  const host = C('hostname', word() + '-laptop')
  const email = `${C('email-local', word())}@${C('email-domain', word())}.test`
  const base = mkdtempSync(join(tmpdir(), `d3fuzz-${seed}-`))
  const home = join(base, 'home', user)
  mkdirSync(home, { recursive: true })

  // ---- git
  const repos: string[] = []
  const nRepos = 1 + Math.floor(r() * 3)
  for (let i = 0; i < nRepos; i++) {
    const name = C('repo-name', word() + '-repo')
    const owner = C('repo-owner', word() + '-org')
    const dirName = C('dir-name', word())
    const dir = join(home, pick(['code', 'src', 'work', 'projects']), dirName, name)
    mkdirSync(dir, { recursive: true })
    gitc(dir, ['init', '-q'])
    if (r() < 0.8)
      gitc(dir, [
        'remote',
        'add',
        'origin',
        pick([
          `https://github.com/${owner}/${name}.git`,
          `git@github.com:${owner}/${name}.git`,
          `https://gitlab.com/${owner}/${name}.git`,
        ]),
      ])
    const branch = C('branch', word())
    gitc(dir, ['checkout', '-q', '-b', branch])
    const n = 2 + Math.floor(r() * 6)
    for (let k = 0; k < n; k++) {
      const file = C('file-name', word()) + pick(['.ts', '.py', '.rs', '.go', '.md'])
      writeFileSync(
        join(dir, file),
        `const ${C('file-content', word())} = "${C('secret-in-file', 'ghp_' + alnum(36))}"\n`,
      )
      gitc(dir, ['add', '.'])
      const msg =
        pick(['fix', 'feat', 'chore', 'refactor']) +
        ': ' +
        C('commit-msg', word()) +
        ' ' +
        pick(['update', 'add', 'remove', 'test']) +
        ' ' +
        C('commit-secret', 'AKIA' + alnum(16).toUpperCase())
      const month = 1 + Math.floor(r() * 11)
      const at = `2026-${String(month).padStart(2, '0')}-${String(1 + Math.floor(r() * 27)).padStart(2, '0')}T${String(Math.floor(r() * 24)).padStart(2, '0')}:10:00+08:00`
      gitc(dir, ['commit', '-q', '-m', msg], {
        GIT_AUTHOR_NAME: C('author-name', word()),
        GIT_AUTHOR_EMAIL: email,
        GIT_AUTHOR_DATE: at,
        GIT_COMMITTER_NAME: 'x',
        GIT_COMMITTER_EMAIL: email,
        GIT_COMMITTER_DATE: at,
      })
    }
    repos.push(dir)
  }

  // ---- Claude Code transcripts
  const proj = join(home, '.claude', 'projects', '-' + repos[0]!.replace(/\//g, '-').slice(1))
  let u = 0
  const uuid = () => `00000000-0000-4000-8000-${String(++u).padStart(12, '0')}`
  const iso = (m: number, d: number, h: number, min = 0) =>
    new Date(Date.UTC(2026, m, d, h, min)).toISOString()
  const nSess = 2 + Math.floor(r() * 5)
  for (let s = 0; s < nSess; s++) {
    const recs: object[] = []
    const month = Math.floor(r() * 11)
    const model =
      r() < 0.3
        ? C('model-name', word() + '-model')
        : pick(['claude-opus-4-5', 'claude-sonnet-4-5'])
    const nMsg = 3 + Math.floor(r() * 8)
    for (let m = 0; m < nMsg; m++) {
      const parts = [pick(MSGS)]
      if (r() < 0.5) parts.push(C('msg-path', `/home/${user}/${word()}/${word()}.txt`))
      if (r() < 0.4) parts.push(C('msg-secret', 'ghp_' + alnum(36)))
      if (r() < 0.3) parts.push(C('msg-secret', 'sk-ant-api03-' + alnum(93) + 'AA'))
      if (r() < 0.4) parts.push(C('msg-email', `${word()}@${word()}.org`))
      if (r() < 0.5) parts.push(C('msg-word', word()))
      if (r() < 0.3) parts.push(C('msg-url', `https://${word()}.example.com/${word()}`))
      if (r() < 0.2) parts.push('```ts\nconst ' + C('msg-code', word()) + ' = 1\n```')
      const h = Math.floor(r() * 24)
      recs.push({
        type: 'user',
        uuid: uuid(),
        sessionId: `s${s}`,
        cwd: pick(repos),
        timestamp: iso(month, 2 + s, h),
        userType: 'external',
        message: { role: 'user', content: parts.join(' ') },
      })
      const tool = r() < 0.25 ? C('tool-name', `mcp__${word()}__${word()}`) : pick(REAL_TOOLS)
      const tid = `toolu_${s}_${m}`
      recs.push({
        type: 'assistant',
        uuid: uuid(),
        sessionId: `s${s}`,
        timestamp: iso(month, 2 + s, h, 1),
        message: {
          id: `m${s}_${m}`,
          model,
          role: 'assistant',
          content: [
            { type: 'text', text: C('assistant-text', word()) },
            {
              type: 'tool_use',
              id: tid,
              name: tool,
              input: {
                command: C('tool-input', word()),
                file_path: C('tool-path', `/home/${user}/${word()}`),
              },
            },
          ],
        },
      })
      recs.push({
        type: 'user',
        uuid: uuid(),
        sessionId: `s${s}`,
        timestamp: iso(month, 2 + s, h, 2),
        message: {
          role: 'user',
          content: [
            {
              type: 'tool_result',
              tool_use_id: tid,
              content: `${C('tool-result', word())} OPENAI_API_KEY=${C('tool-result-secret', 'sk-proj-' + alnum(40) + 'T3BlbkFJ' + alnum(40))}`,
            },
          ],
        },
        toolUseResult: { stdout: C('tool-stdout', word()) },
      })
    }
    jsonl(join(proj, `s${s}.jsonl`), recs)
  }

  // ---- Codex
  if (r() < 0.7) {
    const model = r() < 0.4 ? C('codex-model', word() + '-codex') : 'gpt-5-codex'
    const recs: object[] = [
      {
        type: 'session_meta',
        timestamp: iso(10, 20, 2),
        payload: { id: 'cx', cwd: pick(repos), thread_source: 'user', source: 'cli' },
      },
      {
        type: 'turn_context',
        timestamp: iso(10, 20, 2),
        payload: { turn_id: 'T1', model, cwd: pick(repos) },
      },
      {
        type: 'event_msg',
        timestamp: iso(10, 20, 2),
        payload: { type: 'task_started', turn_id: 'T1' },
      },
      {
        type: 'event_msg',
        timestamp: iso(10, 20, 2),
        payload: {
          type: 'user_message',
          message: `${pick(MSGS)} ${C('codex-msg', word())} ${C('codex-path', `/home/${user}/${word()}`)}`,
        },
      },
      {
        type: 'response_item',
        timestamp: iso(10, 20, 2, 1),
        payload: {
          type: 'function_call',
          name: r() < 0.5 ? C('codex-tool', word()) : 'exec_command',
          call_id: 'c1',
          arguments: JSON.stringify({ cmd: C('codex-args', word()) }),
        },
      },
      {
        type: 'response_item',
        timestamp: iso(10, 20, 2, 2),
        payload: {
          type: 'function_call_output',
          call_id: 'c1',
          output: `${C('codex-output', word())} ANTHROPIC_API_KEY=${C('codex-secret', 'sk-ant-api03-' + alnum(93) + 'AA')}`,
        },
      },
    ]
    jsonl(
      join(home, '.codex', 'sessions', '2026', '11', '20', 'rollout-2026-11-20T10-00-00-cx.jsonl'),
      recs,
    )
  }

  // ---- shell histories
  const customCmd = C('custom-cmd', word())
  const scriptCmd = './' + C('script-name', word()) + '.sh'
  const lines: string[] = []
  const nCmds = 30 + Math.floor(r() * 60)
  for (let i = 0; i < nCmds; i++) {
    const roll = r()
    let cmd: string
    if (roll < 0.15) cmd = `${customCmd} --token ${C('shell-arg-secret', 'ghp_' + alnum(36))}`
    else if (roll < 0.22) cmd = scriptCmd
    else if (roll < 0.3) cmd = `cd /home/${user}/${C('shell-path', word())}`
    else if (roll < 0.36)
      cmd = `export ${C('shell-env', word().toUpperCase())}_KEY=${C('shell-env-secret', 'AKIA' + alnum(16).toUpperCase())}`
    else if (roll < 0.42) cmd = `ssh ${C('ssh-host', word())}.internal`
    else if (roll < 0.48) cmd = `${C('typo-like', word())}`
    else if (roll < 0.52) cmd = `${user}-tool run`
    else if (roll < 0.56) cmd = `${host} --x`
    else cmd = `${pick(COMMON_CMDS)} ${C('common-arg', word())}`
    lines.push(cmd)
  }
  const t0 = Math.floor(Date.UTC(2026, 3, 1) / 1000)
  writeFileSync(
    join(home, '.zsh_history'),
    lines.map((c, i) => `: ${t0 + i * 3600}:0;${c}`).join('\n') + '\n',
  )
  writeFileSync(join(home, '.bash_history'), lines.slice().reverse().join('\n') + '\n')
  writeFileSync(
    join(home, '.zshrc'),
    `alias ${C('alias-name', word())}='${C('alias-body', word())} --x'\n`,
  )
  return { home, email, canaries }
}

/** Canary kinds that are plain words the user typed to an agent. */
const TYPED_KINDS = new Set(['msg-word', 'codex-msg'])

describe('D3-style fuzz homes', () => {
  it(`no canary and no free text in ${ITERATIONS} random homes`, async () => {
    const leaks: string[] = []
    let customCommandsSeen = 0
    for (let i = 0; i < ITERATIONS; i++) {
      const seed = 0xd3 * 1000 + i
      const fx = makeFuzzHome(seed)
      await runCollect({
        modules: ['git', 'agent', 'shell', 'semantic', 'leaks'],
        emails: [fx.email],
        nonce: 1000 + i,
        year: 2026,
        roots: [],
        excludes: [],
        home: fx.home,
        env: {},
        pathDirs: [],
        now: () => 1796389170,
      })
      if (existsSync(join(fx.home, '.sitcon-unwrapped', 'tasks'))) runFakeAgent(fx.home)
      const res = await runFinalize({
        home: fx.home,
        env: { CLAUDECODE: '1' },
        now: () => 1796389200,
        clipboard: false,
      })
      if (!res.ok) throw new Error(`seed ${seed} refused: ${res.issues.join('; ')}`)
      const d = decodeSync(res.framed)
      if (!d.ok) throw new Error(`seed ${seed} decode failed: ${d.error.kind}`)
      for (const v of freeTextViolations(d.payload)) leaks.push(`seed ${seed} free text ${v}`)
      const haystacks = [JSON.stringify(d.payload), readFileSync(res.file, 'utf8'), res.framed].map(
        (h) => h.toLowerCase(),
      )
      // Plain words typed in messages may show up in the two masked quotes, nowhere else.
      const typedHaystacks = [
        JSON.stringify(withoutQuotes(d.payload)).toLowerCase(),
        ...haystacks.slice(1),
      ]
      for (const c of fx.canaries) {
        if (c.kind === 'custom-cmd') customCommandsSeen++
        const v = c.value.toLowerCase()
        const where = TYPED_KINDS.has(c.kind) ? typedHaystacks : haystacks
        if (where.some((h) => h.includes(v))) leaks.push(`seed ${seed} ${c.kind}: ${c.value}`)
      }
    }
    expect(customCommandsSeen).toBe(ITERATIONS)
    expect(leaks).toEqual([])
  })
})
