// Shell history parsers. They yield only the command name (first token, prefixes stripped) and
// the timestamp when the history has one; arguments never leave this file.

export interface HistoryEntry {
  /** First token, or undefined for blank/comment lines. */
  name: string | undefined
  /** Epoch seconds, when the history records time. */
  at: number | undefined
}

/** Prefixes stripped before taking the command name. */
const PREFIXES = new Set([
  'sudo',
  'doas',
  'env',
  'time',
  'nohup',
  'command',
  'builtin',
  'exec',
  'nice',
  'caffeinate',
])
/** sudo/doas/nice options that take a value. */
const OPTS_WITH_VALUE = new Set(['-u', '-g', '-h', '-p', '-C', '-D', '-r', '-t', '-U', '-n'])
const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/

/** Command name of one command line: first token after env assignments and sudo-like prefixes. */
export function commandName(line: string): string | undefined {
  const tokens = line.trim().split(/\s+/)
  let i = 0
  let afterPrefix = false
  while (i < tokens.length) {
    let t = tokens[i]!.replace(/^[({!]+/, '').replace(/^\\/, '')
    if (t === '') {
      i++
      continue
    }
    if (ASSIGNMENT.test(t)) {
      i++
      continue
    }
    if (PREFIXES.has(t)) {
      afterPrefix = true
      i++
      continue
    }
    if (afterPrefix && t.startsWith('-')) {
      i += OPTS_WITH_VALUE.has(t) ? 2 : 1
      continue
    }
    t = t.replace(/[;|&)}]+$/, '')
    if (t === '' || t.startsWith('#')) return undefined
    return t
  }
  return undefined
}

/** fish_history: YAML-like `- cmd: …` followed by `  when: <epoch>`. */
export function* parseFish(lines: Iterable<string>): Generator<HistoryEntry> {
  let cur: HistoryEntry | undefined
  for (const line of lines) {
    if (line.startsWith('- cmd: ')) {
      if (cur) yield cur
      cur = { name: commandName(line.slice(7).replace(/\\n.*$/, '')), at: undefined }
    } else if (cur && line.startsWith('  when: ')) {
      const n = Number(line.slice(8).trim())
      if (Number.isFinite(n)) cur.at = n
    }
  }
  if (cur) yield cur
}

const ZSH_EXTENDED = /^: (\d+):\d+;(.*)$/

/** zsh history: extended `: <epoch>:<elapsed>;cmd` or plain lines; `\` continues a command. */
export function* parseZsh(lines: Iterable<string>): Generator<HistoryEntry> {
  let continued = false
  for (const line of lines) {
    if (continued) {
      continued = line.endsWith('\\')
      continue
    }
    continued = line.endsWith('\\')
    const m = ZSH_EXTENDED.exec(line)
    if (m) yield { name: commandName(m[2] ?? ''), at: Number(m[1]) }
    else if (line.trim() !== '') yield { name: commandName(line), at: undefined }
  }
}

/** bash history: optional `#<epoch>` line before each command (HISTTIMEFORMAT). */
export function* parseBash(lines: Iterable<string>): Generator<HistoryEntry> {
  let at: number | undefined
  for (const line of lines) {
    const m = /^#(\d{9,11})$/.exec(line)
    if (m) {
      at = Number(m[1])
      continue
    }
    if (line.trim() === '') continue
    yield { name: commandName(line), at }
    at = undefined
  }
}
