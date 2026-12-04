import { parseArgs as parse } from 'node:util'

import { PAYLOAD_YEAR } from '@unwrapped/codec/node'

import { MODULE_NAMES, type ModuleName } from './modules/types'

export type Command =
  | { kind: 'help' }
  | { kind: 'version' }
  | {
      kind: 'collect'
      modules: ModuleName[]
      emails: string[]
      nonce: number
      roots: string[]
      excludes: string[]
      year: number
    }
  | { kind: 'finalize'; clipboard: boolean }
  | { kind: 'clean'; all: boolean }
  | { kind: 'error'; message: string }

export const USAGE = `Usage:
  unwrapped collect --modules git,agent,shell,semantic,leaks --emails a@b,c@d --nonce 42130613
                    [--root DIR]... [--exclude DIR]... [--year 2026]
  unwrapped finalize [--no-clipboard]
  unwrapped clean [--all]
  unwrapped --help | --version

collect reads local git, agent and shell history and keeps only aggregate counts.
finalize checks the results, writes ~/.sitcon-unwrapped/sc42.txt, copies the string to the
clipboard and prints it as the last line.
clean deletes the temporary files (state.json, tasks/, labels/); --all also deletes sc42.txt.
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
        nonce: { type: 'string' },
        root: { type: 'string', multiple: true },
        exclude: { type: 'string', multiple: true },
        year: { type: 'string' },
        'no-clipboard': { type: 'boolean' },
        all: { type: 'boolean' },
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
  if (cmd === 'finalize') return { kind: 'finalize', clipboard: !values['no-clipboard'] }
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
  return {
    kind: 'collect',
    modules: MODULE_NAMES.filter((m) => modules.includes(m)),
    emails,
    nonce: Number(values.nonce),
    roots: values.root ?? [],
    excludes: values.exclude ?? [],
    year,
  }
}
