// Repo discovery (PLAN-impl 2.2): walk the home directory to depth 4 pruning heavy directories,
// match entries named `.git` (directory or file, so worktrees and submodules count), then add
// the working directories seen in agent transcripts and any --root. --exclude prunes prefixes.

import { readdir } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'

import { git } from './exec'

/** Directory names never entered during the walk. */
export const PRUNE = new Set([
  'node_modules',
  '.cache',
  '.cargo',
  '.rustup',
  '.npm',
  '.pnpm-store',
  '.yarn',
  '.nvm',
  '.pyenv',
  '.venv',
  'venv',
  '.gradle',
  '.m2',
  '.android',
  '.vscode-server',
  '.local',
  '.Trash',
  'Library',
  'go',
  'target',
  'dist',
  'build',
  'vendor',
  '.git',
  'snap',
  '.steam',
  '.var',
  'Pods',
])

const HOME_DEPTH = 4
const ROOT_DEPTH = 6

function excluded(path: string, excludes: readonly string[]): boolean {
  return excludes.some((e) => path === e || path.startsWith(e.endsWith(sep) ? e : e + sep))
}

async function walk(
  dir: string,
  depth: number,
  excludes: readonly string[],
  found: Set<string>,
): Promise<void> {
  if (excluded(dir, excludes)) return
  let entries
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch {
    return
  }
  if (entries.some((e) => e.name === '.git')) found.add(dir)
  if (depth === 0) return
  await Promise.all(
    entries
      .filter((e) => e.isDirectory() && !e.isSymbolicLink() && !PRUNE.has(e.name))
      .map((e) => walk(join(dir, e.name), depth - 1, excludes, found)),
  )
}

export interface RepoLocation {
  /** Work tree top level. */
  top: string
  /** Shared git dir: worktrees of one repo share it, so it is the repo identity. */
  common: string
}

/**
 * All git repos to read, deduplicated by their common git dir (worktrees collapse to one) and
 * sorted for deterministic output.
 */
export async function discoverRepos(opts: {
  home: string
  roots: readonly string[]
  excludes: readonly string[]
  cwds: Iterable<string>
}): Promise<RepoLocation[]> {
  const excludes = opts.excludes.map((e) => resolve(opts.home, e))
  const candidates = new Set<string>()
  await walk(opts.home, HOME_DEPTH, excludes, candidates)
  for (const r of opts.roots) await walk(resolve(opts.home, r), ROOT_DEPTH, excludes, candidates)
  for (const c of opts.cwds) if (!excluded(c, excludes)) candidates.add(c)

  const byCommon = new Map<string, RepoLocation>()
  for (const dir of [...candidates].sort()) {
    const out = await git(['rev-parse', '--show-toplevel', '--git-common-dir'], dir)
    if (!out) continue
    const [top, commonRaw] = out.trim().split('\n')
    if (!top || !commonRaw || excluded(top, excludes)) continue
    const common = resolve(top, commonRaw)
    const prev = byCommon.get(common)
    if (!prev || top < prev.top) byCommon.set(common, { top, common })
  }
  return [...byCommon.values()].sort((a, b) =>
    a.common < b.common ? -1 : a.common > b.common ? 1 : 0,
  )
}
