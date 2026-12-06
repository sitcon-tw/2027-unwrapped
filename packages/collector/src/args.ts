import { parseArgs as parse } from 'node:util'

import { PAYLOAD_YEAR } from '@unwrapped/codec/node'

import { isGithubLogin } from './identity'
import { MODULE_NAMES, type ModuleName } from './modules/types'

export type Command =
  | { kind: 'help' }
  | { kind: 'version' }
  | {
      kind: 'collect'
      modules: ModuleName[]
      emails: string[]
      github: string | null
      nonce: number
      roots: string[]
      excludes: string[]
      year: number
      /** Plain output for an agent: no animation, no art, no stats. */
      agent: boolean
    }
  | { kind: 'finalize'; clipboard: boolean; agent: boolean }
  | { kind: 'clean'; all: boolean }
  | { kind: 'error'; message: string }

export const USAGE = `SITCON 2027 Unwrapped — 2026 程式人年度回顧 CLI

用法：
  unwrapped collect --modules git,agent,shell,semantic,leaks --nonce 42130613
                    [--github LOGIN] [--emails a@b,c@d]
                    [--root DIR]... [--exclude DIR]... [--year 2026] [--agent]
  unwrapped finalize [--no-clipboard] [--agent]
  unwrapped clean [--all]
  unwrapped --help | --version

指令：
  collect   掃描本機的 git、agent 對話與 shell 紀錄。輸出結果以彙總統計為主，另含最多兩句
            你打過的話（今年第一則訊息與一句抱怨，已遮蔽程式碼、路徑與機密）、
            agent 寫的三句評語，以及一些確切的時間點。
            透過 git config、GitHub noreply（--github）與 --emails 比對 commit 作者，
            email 不會寫入輸出結果。
  finalize  驗證資料、寫入 ~/.sitcon-unwrapped/sc42.txt、複製到剪貼簿，並於最後一行輸出字串。
  clean     清除暫存檔（state.json、tasks/、labels/、semantic-key.json）；
            加上 --all 一併刪除 sc42.txt。

選項：
  --agent   供 agent 呼叫用：關閉動畫與 ASCII 圖，只輸出純文字。
`

const list = (v: string | undefined): string[] =>
  (v ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

/** Parse argv (without node and script). Never throws. */
export function parseArgs(argv: readonly string[]): Command {
  let parsed
  try {
    parsed = parse({
      args: [...argv],
      allowPositionals: true,
      strict: true,
      options: {
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean', short: 'v' },
        modules: { type: 'string' },
        emails: { type: 'string' },
        github: { type: 'string' },
        nonce: { type: 'string' },
        root: { type: 'string', multiple: true },
        exclude: { type: 'string', multiple: true },
        year: { type: 'string' },
        'no-clipboard': { type: 'boolean' },
        all: { type: 'boolean' },
        agent: { type: 'boolean' },
      },
    })
  } catch (e) {
    return { kind: 'error', message: (e as Error).message }
  }
  const { values, positionals } = parsed
  if (values.help) return { kind: 'help' }
  if (values.version) return { kind: 'version' }
  const cmd = positionals[0]
  if (positionals.length > 1)
    return { kind: 'error', message: `unexpected argument: ${positionals[1]}` }
  const agent = values.agent === true
  if (cmd === 'finalize') return { kind: 'finalize', clipboard: !values['no-clipboard'], agent }
  if (cmd === 'clean') return { kind: 'clean', all: values.all === true }
  if (cmd !== 'collect')
    return cmd === undefined
      ? { kind: 'help' }
      : { kind: 'error', message: `unknown command: ${cmd}` }

  const modules = list(values.modules ?? 'git,agent,shell')
  const unknown = modules.filter((m) => !(MODULE_NAMES as readonly string[]).includes(m))
  if (unknown.length) return { kind: 'error', message: `unknown module: ${unknown.join(', ')}` }
  if (
    values.nonce === undefined ||
    !/^\d{1,10}$/.test(values.nonce) ||
    Number(values.nonce) > 4294967295
  ) {
    return { kind: 'error', message: '--nonce must be a whole number from the prompt' }
  }
  const year = values.year === undefined ? PAYLOAD_YEAR : Number(values.year)
  if (!Number.isInteger(year) || year < 2000 || year > 2100)
    return { kind: 'error', message: '--year must be a year' }
  const emails = list(values.emails)
  if (emails.some((e) => !/^[^\s@]+@[^\s@]+$/.test(e)))
    return { kind: 'error', message: '--emails must be comma-separated addresses' }
  const github = values.github ?? null
  if (github !== null && !isGithubLogin(github))
    return { kind: 'error', message: '--github must be a GitHub username' }
  return {
    kind: 'collect',
    modules: MODULE_NAMES.filter((m) => modules.includes(m)),
    emails,
    github,
    nonce: Number(values.nonce),
    roots: values.root ?? [],
    excludes: values.exclude ?? [],
    year,
    agent,
  }
}
