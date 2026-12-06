// Module adapter contract. Every data module (git, agent, shell, and B5's semantic and leaks)
// implements ModuleAdapter: collect(ctx) -> ModuleResult, with its own data range.

import type { SourceRange } from '@unwrapped/codec/node'

import type { AgentSession } from '../agents/types'

export type ModuleName = 'git' | 'agent' | 'shell' | 'semantic' | 'leaks'

/** Top-level payload key per module (codes.json `module`). */
export const MODULE_KEY: Record<ModuleName, 1 | 2 | 3 | 4 | 5> = {
  git: 1,
  agent: 2,
  shell: 3,
  semantic: 4,
  leaks: 5,
}

export const MODULE_NAMES: readonly ModuleName[] = ['git', 'agent', 'shell', 'semantic', 'leaks']

/** Category of a data source, used in error messages (never a path). */
export type SourceKind =
  | 'git'
  | 'claude-code'
  | 'claude-history'
  | 'codex'
  | 'shell-fish'
  | 'shell-zsh'
  | 'shell-bash'
  | 'other'

export interface CollectContext {
  /** Home directory to read (os.homedir() in the CLI, a fixture in tests). */
  home: string
  /** Year to cover (2026). */
  year: number
  /**
   * Extra author emails from `--emails`, lower-cased. The git module adds the git config
   * addresses and the GitHub noreply forms on this machine (identity.ts).
   */
  emails: readonly string[]
  /** Validated GitHub login from `--github`; only used to match noreply commit emails. */
  github: string | null
  /** Prompt nonce, seeds the repo-hash salt. */
  nonce: number
  /** Extra directories to search for git repos. */
  roots: readonly string[]
  /**
   * Path prefixes (`--exclude`) that git repo discovery never enters. Only git uses them: agent
   * logs and shell history are read from their usual places regardless.
   */
  excludes: readonly string[]
  /** Enabled modules. */
  modules: ReadonlySet<ModuleName>
  /**
   * Environment: app data locations (XDG_*, ZDOTDIR, CLAUDE_CONFIG_DIR, CODEX_HOME, ...), history
   * size limits (HISTSIZE, HISTFILESIZE, SAVEHIST) and PATH. HISTFILE is not read: each shell's
   * history comes from its default file (under ZDOTDIR or XDG_DATA_HOME when set).
   */
  env: Readonly<Record<string, string | undefined>>
  /** Directories searched for executables (typo detection ignores names found there). */
  pathDirs: readonly string[]
  /** Records a failed source category. Messages never contain paths. */
  warn: (kind: SourceKind, what: string) => void
  /**
   * Working directories seen in agent transcripts, filled by the agent module and read by git
   * repo discovery. Kept in memory only.
   */
  agentCwds: Set<string>
  /** In-memory hand-off between modules (B5 reads `humanMessages`, `repoNames`). Never serialized into the payload. */
  shared: SharedData
}

/** Data one module hands to another inside the collector process. Never enters the payload. */
export interface SharedData {
  /** Human-typed agent messages with time and session, for B5's semantic sampling and leak scan. */
  humanMessages: HumanMessageRef[]
  /** Human agent sessions (events in order), for B5's session skeletons. */
  sessions: AgentSession[]
  /** Repo names ("owner/name" and directory names) for B5's verdict check. */
  repoNames: Set<string>
}

export interface HumanMessageRef {
  agent: number
  session: string
  at: number
  offset: number
  text: string
}

/** Short human-readable summary lines for the terminal preview. */
export interface PreviewLine {
  label: string
  value: string
}

export interface ModuleResult<T = unknown> {
  /** The module's payload map (number keys), or null when the module found no data at all. */
  data: T | null
  /** meta 6 entries: actual first/last day of every source that produced data. */
  dataRange: SourceRange[]
  /** Terminal preview lines. */
  preview: PreviewLine[]
}

export interface ModuleAdapter<T = unknown> {
  name: ModuleName
  collect(ctx: CollectContext): Promise<ModuleResult<T>>
}

/** Track first/last local day per source. */
export class RangeTracker {
  private readonly ranges = new Map<number, [number, number]>()
  add(source: number, day: number): void {
    const r = this.ranges.get(source)
    if (!r) this.ranges.set(source, [day, day])
    else {
      if (day < r[0]) r[0] = day
      if (day > r[1]) r[1] = day
    }
  }
  list(): SourceRange[] {
    return [...this.ranges.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([s, [f, l]]) => [s, f, l] as const)
  }
}
