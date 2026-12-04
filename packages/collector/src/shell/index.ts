// Shell module: fish, zsh and bash history. Only command names (first token) are counted;
// arguments are dropped while parsing.

import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

import {
  ShellKey,
  type CommandCount,
  type ShellModule,
  type TypoCount,
} from '@unwrapped/codec/node'

import { commandId, commandName as dictName, SHELL, SOURCE } from '../dicts'
import { lines } from '../jsonl'
import {
  RangeTracker,
  type CollectContext,
  type ModuleAdapter,
  type ModuleResult,
  type SourceKind,
} from '../modules/types'
import { dayString, localTime, machineOffset } from '../time'
import { parseBash, parseFish, parseZsh, type HistoryEntry } from './parse'
import { identityTokens, isSensitiveName } from './sensitive'
import { intendedCommand } from './typo'

interface ShellSpec {
  shell: number
  source: number
  kind: SourceKind
  files: (ctx: CollectContext) => string[]
  parse: (lines: Iterable<string>) => Iterable<HistoryEntry>
  /** Env vars that cap the history size. */
  limitVars: string[]
}

const SHELLS: ShellSpec[] = [
  {
    shell: SHELL.fish,
    source: SOURCE.fish,
    kind: 'shell-fish',
    files: (ctx) => [
      join(ctx.env.XDG_DATA_HOME ?? join(ctx.home, '.local', 'share'), 'fish', 'fish_history'),
    ],
    parse: parseFish,
    limitVars: [],
  },
  {
    shell: SHELL.zsh,
    source: SOURCE.zsh,
    kind: 'shell-zsh',
    files: (ctx) => {
      const base = ctx.env.ZDOTDIR ?? ctx.home
      return [join(base, '.zsh_history'), join(base, '.zhistory'), join(ctx.home, '.histfile')]
    },
    parse: parseZsh,
    limitVars: ['SAVEHIST'],
  },
  {
    shell: SHELL.bash,
    source: SOURCE.bash,
    kind: 'shell-bash',
    files: (ctx) => [join(ctx.home, '.bash_history')],
    parse: parseBash,
    limitVars: ['HISTFILESIZE', 'HISTSIZE'],
  },
]

/** Entry counts that look like a history cut at a default HISTSIZE / SAVEHIST / fish limit. */
const ROUND_LIMITS = new Set([500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 262144])

/** Unknown command names stored as text must look like a plain command name. */
const STORABLE = /^[A-Za-z][A-Za-z0-9._+-]{0,23}$/
/** Unknown names need this many uses before they can appear as text. */
const MIN_TEXT_COUNT = 3

/** Plausible secret or noise: long, or many digits. Never stored. */
function looksRandom(name: string): boolean {
  return name.length > 16 || (name.match(/\d/g)?.length ?? 0) >= 4
}

async function readLines(path: string): Promise<string[] | undefined> {
  const out: string[] = []
  try {
    for await (const l of lines(path)) out.push(l)
  } catch {
    return undefined
  }
  return out
}

/** Executables on PATH plus alias/function names from shell rc files (names only). */
async function knownNames(ctx: CollectContext): Promise<Set<string>> {
  const known = new Set<string>()
  for (const dir of ctx.pathDirs) {
    try {
      for (const n of await readdir(dir)) known.add(n)
    } catch {
      /* missing PATH entry */
    }
  }
  const rcs = [
    '.bashrc',
    '.bash_aliases',
    '.bash_profile',
    '.zshrc',
    '.zsh_aliases',
    '.profile',
    '.config/fish/config.fish',
  ]
  const ALIAS = /^\s*(?:alias|abbr)\s+(?:-{1,2}[\w-]+\s+)*([A-Za-z0-9._+-]+)[=\s]/gm
  const FUNC = /^\s*(?:function\s+([A-Za-z0-9._+-]+)|([A-Za-z0-9._+-]+)\s*\(\)\s*\{)/gm
  for (const rc of rcs) {
    let text: string
    try {
      text = await readFile(join(ctx.home, rc), 'utf8')
    } catch {
      continue
    }
    for (const m of text.matchAll(ALIAS)) if (m[1]) known.add(m[1])
    for (const m of text.matchAll(FUNC)) {
      const n = m[1] ?? m[2]
      if (n) known.add(n)
    }
  }
  try {
    for (const f of await readdir(join(ctx.home, '.config', 'fish', 'functions'))) {
      if (f.endsWith('.fish')) known.add(f.slice(0, -5))
    }
  } catch {
    /* no fish functions */
  }
  return known
}

export const shellModule: ModuleAdapter<ShellModule> = {
  name: 'shell',
  async collect(ctx: CollectContext): Promise<ModuleResult<ShellModule>> {
    const counts = new Map<string, number>()
    const shells: number[] = []
    const range = new RangeTracker()
    let total = 0
    let timed = false
    let truncated = false
    const notes: string[] = []

    for (const spec of SHELLS) {
      let read = false
      for (const file of spec.files(ctx)) {
        const ls = await readLines(file)
        if (ls === undefined) {
          ctx.warn(spec.kind, 'history could not be read')
          continue
        }
        if (ls.length === 0) continue
        read = true
        let entries = 0
        let fileTimed = false
        for (const e of spec.parse(ls)) {
          entries++
          if (e.at !== undefined) {
            const off = machineOffset(e.at)
            const t = localTime(e.at, off)
            if (t.year !== ctx.year) continue
            fileTimed = true
            range.add(spec.source, t.day)
          }
          if (!e.name) continue
          total++
          counts.set(e.name, (counts.get(e.name) ?? 0) + 1)
        }
        if (fileTimed) timed = true
        const limit = spec.limitVars
          .map((v) => Number(ctx.env[v]))
          .find((n) => Number.isFinite(n) && n > 0)
        if ((limit !== undefined && entries >= limit) || ROUND_LIMITS.has(entries)) {
          truncated = true
          notes.push(`${spec.kind}: ${entries} entries, looks capped by the history size`)
        }
        if (!fileTimed && spec.shell === SHELL.bash)
          notes.push('shell-bash: no timestamps (HISTTIMEFORMAT unset)')
      }
      if (read) shells.push(spec.shell)
    }
    if (shells.length === 0)
      return {
        data: null,
        dataRange: [],
        preview: [{ label: 'shell history', value: 'none found' }],
      }

    const known = await knownNames(ctx)
    const identity = identityTokens(ctx)
    /** Unknown names never stored as text: identity matches and hex ids. */
    const anonymous = new Set<string>()
    let anonymized = 0
    for (const [name, n] of counts) {
      if (commandId(name) === undefined && isSensitiveName(name, identity)) {
        anonymous.add(name)
        anonymized += n
      }
    }

    const ranked = [...counts.entries()].sort(
      (a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0),
    )
    const top: CommandCount[] = []
    for (const [name, n] of ranked) {
      if (top.length >= 20) break
      const id = commandId(name)
      if (id !== undefined) top.push([id, n])
      else if (
        n >= MIN_TEXT_COUNT &&
        STORABLE.test(name) &&
        !looksRandom(name) &&
        !anonymous.has(name) &&
        intendedCommand(name, known) === undefined
      ) {
        top.push([name, n])
      }
    }
    // Dictionary ids and text ties: count desc, then ids before text, ids ascending, text ascending.
    top.sort((a, b) => b[1] - a[1] || cmpRef(a[0], b[0]))

    const typoMap = new Map<string, [number, number]>()
    let typoTotal = 0
    for (const [name, n] of counts) {
      const intended = intendedCommand(name, known)
      if (intended === undefined) continue
      typoTotal += n
      if (looksRandom(name) || anonymous.has(name)) continue
      typoMap.set(name, [intended, n])
    }
    const typos: TypoCount[] = [...typoMap.entries()]
      .sort((a, b) => b[1][1] - a[1][1] || a[1][0] - b[1][0] || (a[0] < b[0] ? -1 : 1))
      .slice(0, 10)
      .map(([typed, [intended, n]]) => [typed, intended, n] as const)

    const data: ShellModule = {
      [ShellKey.total]: total,
      [ShellKey.top]: top,
      [ShellKey.typos]: typos,
      [ShellKey.typoTotal]: typoTotal,
      [ShellKey.shells]: shells.sort((a, b) => a - b),
      [ShellKey.timed]: timed,
      [ShellKey.truncated]: truncated,
      [ShellKey.distinct]: counts.size,
    }
    const preview = [
      { label: 'commands', value: `${total} (${counts.size} distinct)` },
      ...(anonymized > 0
        ? [{ label: 'other', value: `${anonymized} (names hidden: they look personal)` }]
        : []),
      {
        label: 'top 5',
        value: top
          .slice(0, 5)
          .map(([c, n]) => `${typeof c === 'number' ? dictName(c) : c} ${n}`)
          .join(', '),
      },
      {
        label: 'typos',
        value:
          typos
            .slice(0, 3)
            .map(([t, i, n]) => `${t}->${dictName(i)} x${n}`)
            .join(', ') || 'none',
      },
      ...range.list().map(([src, f, l]) => ({
        label: `range ${SHELLS.find((x) => x.source === src)?.kind.slice(6) ?? ''}`,
        value: `${dayString(f)} .. ${dayString(l)}`,
      })),
      ...notes.map((n) => ({ label: 'note', value: n })),
    ]
    return { data, dataRange: range.list(), preview }
  },
}

function cmpRef(a: number | string, b: number | string): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  if (typeof a === 'number') return -1
  if (typeof b === 'number') return 1
  return a < b ? -1 : a > b ? 1 : 0
}
