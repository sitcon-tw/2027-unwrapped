// Test fixture for B5: a home directory with Claude Code and Codex transcripts, a fish history
// and one git repo, seeded with canaries that must never reach a task file or the payload.

import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { fake, SAMPLE_KEYS } from '../leaks/fixtures'

export const B5_EMAIL = 'dev@canary.test'
export const B5_NONCE = 73190544

export const CANARY = {
  repo: 'zebra-canary-b5',
  owner: 'canary-owner-b5',
  path: '/home/u/canary-secret-dir/plan-canary.txt',
  codeToken: 'CANARY_CODE_TOKEN_42',
  logToken: 'CanaryLogFailureX',
  toolText: 'CANARY_TOOL_RESULT_TEXT',
  email: 'canary.person@example.org',
  pasted: SAMPLE_KEYS.github,
  read: SAMPLE_KEYS.openai,
  readCodex: SAMPLE_KEYS.anthropic,
  shell: SAMPLE_KEYS.aws,
  example: 'AKIAIOSFODNN7EXAMPLE',
} as const

/** Typed messages, one array per Claude Code session. */
const SESSIONS: { plan?: boolean; messages: string[]; tools: string[]; interrupts?: number }[] = [
  {
    messages: [
      `幫我看 ${CANARY.path} 為什麼讀不到`,
      '不對，我沒叫你改那個檔案',
      '你剛剛不是這樣說的？？',
      `我的 token 是 ${CANARY.pasted} 幫我設定好`,
      '為什麼這裡會 race？',
    ],
    tools: ['Read', 'Read', 'Edit', 'Bash'],
    interrupts: 1,
  },
  {
    plan: true,
    messages: [
      `先別寫 code，列出把 ${CANARY.repo} 換成 monorepo 的步驟`,
      '第三步可以拆開嗎？',
      `程式在這:\n\`\`\`ts\nconst ${CANARY.codeToken} = 1\n\`\`\`\n這段在幹嘛？`,
      '好，照計畫做，謝謝！',
    ],
    tools: ['Read', 'Glob', 'Write', 'Bash', 'Bash'],
  },
  {
    messages: [
      `跑起來壞掉了\nTraceback (most recent call last):\n  File "app.py", line 3, in <module>\nValueError: ${CANARY.logToken}\n怎麼辦？`,
      '還是壞的啊，你說修好了',
      '又壞了！！你到底有沒有在看',
      `寄信給 ${CANARY.email} 問問看可以嗎？`,
      '太慢了',
    ],
    tools: ['Bash', 'Bash', 'Edit', 'Bash'],
    interrupts: 2,
  },
  {
    messages: [
      '設定檔在哪？',
      '這要怎麼部署到 staging？',
      '不要用 Redux，改成 Zustand 可以嗎？',
      '講重點就好，不用一大段',
      '你確定嗎？',
      '哈哈好吧',
    ],
    tools: ['Grep', 'Read'],
  },
]

function git(cwd: string, args: string[], env: Record<string, string> = {}): void {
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

function jsonl(path: string, records: object[]): void {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, records.map((r) => JSON.stringify(r)).join('\n') + '\n')
}

/** 2026-11-<day> at <hour>:00 Asia/Taipei, as ISO UTC. */
const iso = (day: number, hour: number, minute = 0) =>
  new Date(Date.UTC(2026, 10, day, hour - 8, minute)).toISOString()

export interface B5Home {
  base: string
  home: string
}

export function makeB5Home(): B5Home {
  const base = mkdtempSync(join(tmpdir(), 'sc42-b5-'))
  const home = join(base, 'home')
  mkdirSync(home, { recursive: true })

  // git repo with a github remote: its name must never appear in a verdict or task file
  const repo = join(home, 'code', CANARY.repo)
  mkdirSync(repo, { recursive: true })
  git(repo, ['init', '-q'])
  git(repo, ['remote', 'add', 'origin', `https://github.com/${CANARY.owner}/${CANARY.repo}.git`])
  for (const [i, at] of ['2026-03-02T10:00:00+08:00', '2026-11-03T23:30:00+08:00'].entries()) {
    writeFileSync(join(repo, `f${i}.ts`), `export const x${i} = ${i}\n`)
    git(repo, ['add', '.'])
    git(repo, ['commit', '-q', '-m', `feat: step ${i}`], {
      GIT_AUTHOR_NAME: 'Dev',
      GIT_AUTHOR_EMAIL: B5_EMAIL,
      GIT_AUTHOR_DATE: at,
      GIT_COMMITTER_NAME: 'Dev',
      GIT_COMMITTER_EMAIL: B5_EMAIL,
      GIT_COMMITTER_DATE: at,
    })
  }

  // Claude Code transcripts
  const proj = join(home, '.claude', 'projects', '-home-u-code')
  let n = 0
  const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`
  SESSIONS.forEach((s, si) => {
    const sid = `sess-${si}`
    const recs: object[] = []
    const day = 2 + si * 3
    s.messages.forEach((text, mi) => {
      const hour = (9 + si * 5 + mi) % 24
      recs.push({
        type: 'user',
        uuid: uuid(),
        sessionId: sid,
        cwd: repo,
        timestamp: iso(day, hour),
        ...(s.plan ? { permissionMode: 'plan' } : {}),
        message: { role: 'user', content: text },
      })
      const tool = s.tools[mi % s.tools.length] ?? 'Read'
      const tid = `toolu_${si}_${mi}`
      recs.push({
        type: 'assistant',
        uuid: uuid(),
        sessionId: sid,
        timestamp: iso(day, hour, 1),
        message: {
          id: `msg_${si}_${mi}`,
          model: 'claude-opus-4-5',
          role: 'assistant',
          content: [{ type: 'tool_use', id: tid, name: tool, input: { file_path: CANARY.path } }],
        },
      })
      recs.push({
        type: 'user',
        uuid: uuid(),
        sessionId: sid,
        timestamp: iso(day, hour, 2),
        message: {
          role: 'user',
          content: [
            {
              type: 'tool_result',
              tool_use_id: tid,
              content:
                si === 0 && mi === 0
                  ? `${CANARY.toolText}\nOPENAI_API_KEY=${CANARY.read}\nAWS_ACCESS_KEY_ID=${CANARY.example}`
                  : `${CANARY.toolText} ok ${mi}`,
            },
          ],
        },
        toolUseResult: { stdout: `${CANARY.toolText} never read` },
      })
      if (mi < (s.interrupts ?? 0))
        recs.push({
          type: 'user',
          uuid: uuid(),
          sessionId: sid,
          timestamp: iso(day, hour, 3),
          message: { role: 'user', content: '[Request interrupted by user]' },
        })
    })
    jsonl(join(proj, `${sid}.jsonl`), recs)
  })

  // Codex session: one typed message and a tool output with a key
  jsonl(
    join(home, '.codex', 'sessions', '2026', '11', '20', 'rollout-2026-11-20T10-00-00-b5.jsonl'),
    [
      {
        type: 'session_meta',
        timestamp: iso(20, 10),
        payload: { id: 'codex-b5', cwd: repo, thread_source: 'user' },
      },
      { type: 'turn_context', timestamp: iso(20, 10), payload: { model: 'gpt-5-codex' } },
      {
        type: 'event_msg',
        timestamp: iso(20, 10),
        payload: { type: 'task_started', turn_id: 't1' },
      },
      {
        type: 'event_msg',
        timestamp: iso(20, 10),
        payload: { type: 'user_message', message: '這個 flag 是做什麼的？' },
      },
      {
        type: 'response_item',
        timestamp: iso(20, 10, 1),
        payload: { type: 'function_call', name: 'shell', call_id: 'c1', arguments: '{}' },
      },
      {
        type: 'response_item',
        timestamp: iso(20, 10, 2),
        payload: {
          type: 'function_call_output',
          call_id: 'c1',
          output: `ANTHROPIC_API_KEY=${CANARY.readCodex}`,
        },
      },
    ],
  )

  // fish history: a real-looking key and an example key
  const fish = join(home, '.local', 'share', 'fish')
  mkdirSync(fish, { recursive: true })
  const when = (d: number) => Math.floor(Date.UTC(2026, 9, d, 2) / 1000)
  writeFileSync(
    join(fish, 'fish_history'),
    [
      `- cmd: export AWS_ACCESS_KEY_ID=${CANARY.shell}`,
      `  when: ${when(5)}`,
      `- cmd: aws configure set aws_access_key_id ${CANARY.example}`,
      `  when: ${when(6)}`,
      `- cmd: echo ${fake(8)}`,
      `  when: ${when(7)}`,
      '',
    ].join('\n'),
  )
  return { base, home }
}
