import { homedir } from 'node:os'
import { delimiter } from 'node:path'

import { MODULES, COLLECT_ORDER } from './modules/registry'
import type { CollectContext, ModuleName, ModuleResult, SourceKind } from './modules/types'
import { outPaths, removeTemporary } from './paths'
import { STATE_VERSION, writeState, type CollectState } from './state'
import { COLLECTOR_VERSION } from './version'

export interface CollectOptions {
  modules: ModuleName[]
  /** Extra author emails (`--emails`); git config addresses are added by the git module. */
  emails: string[]
  /** GitHub login (`--github`), already validated; matches noreply commit emails. */
  github?: string | null
  nonce: number
  year: number
  roots: string[]
  excludes: string[]
  home?: string
  env?: Readonly<Record<string, string | undefined>>
  /** Clock in epoch seconds (tests). */
  now?: () => number
  /** PATH directories for typo detection; defaults to $PATH. */
  pathDirs?: string[]
}

export interface CollectOutcome {
  state: CollectState
  /** Modules asked for that this build cannot collect. */
  unavailable: ModuleName[]
  seconds: number
}

const nowSeconds = () => Math.floor(Date.now() / 1000)

/** Run every enabled module and save the aggregated results for finalize. */
export async function runCollect(opts: CollectOptions): Promise<CollectOutcome> {
  const now = opts.now ?? nowSeconds
  const startedAt = now()
  const home = opts.home ?? homedir()
  const env = opts.env ?? process.env
  // A previous run that never reached finalize leaves stale files behind; start clean.
  await removeTemporary(outPaths(home))
  const warnings: string[] = []
  const enabled = new Set(opts.modules)
  const ctx: CollectContext = {
    home,
    year: opts.year,
    emails: [...new Set(opts.emails.map((e) => e.trim().toLowerCase()).filter(Boolean))],
    github: opts.github ?? null,
    nonce: opts.nonce,
    roots: opts.roots,
    excludes: opts.excludes,
    modules: enabled,
    env,
    pathDirs: opts.pathDirs ?? (env.PATH ?? '').split(delimiter).filter(Boolean),
    warn: (kind: SourceKind, what: string) => warnings.push(`${kind}: ${what}`),
    agentCwds: new Set(),
    shared: { humanMessages: [], sessions: [], repoNames: new Set() },
  }

  const results: Partial<Record<ModuleName, ModuleResult>> = {}
  const unavailable: ModuleName[] = []
  for (const name of COLLECT_ORDER) {
    if (!enabled.has(name)) continue
    const m = MODULES[name]
    if (!m) {
      unavailable.push(name)
      continue
    }
    try {
      results[name] = await m.collect(ctx)
    } catch {
      warnings.push(`${name}: module failed`)
    }
  }

  const state: CollectState = {
    v: STATE_VERSION,
    collector: COLLECTOR_VERSION,
    startedAt,
    nonce: opts.nonce,
    year: opts.year,
    modules: opts.modules,
    results,
    warnings,
    local: { repoNames: [...ctx.shared.repoNames].sort() },
  }
  await writeState(outPaths(home).state, state)
  return { state, unavailable, seconds: now() - startedAt }
}
