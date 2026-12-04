// state.json: the hand-off between `collect` and `finalize`. It holds only module payload maps
// (already aggregated), preview lines and the private repo-name list for B5. Written with mode
// 0600 and deleted by finalize.

import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

import type { LocalState } from './modules/registry'
import type { ModuleName, ModuleResult } from './modules/types'

export const STATE_VERSION = 1

export interface CollectState {
  v: typeof STATE_VERSION
  collector: string
  /** Epoch seconds when collect started. */
  startedAt: number
  nonce: number
  year: number
  /** Modules the prompt asked for. */
  modules: ModuleName[]
  results: Partial<Record<ModuleName, ModuleResult>>
  /** Source categories that failed (never paths). */
  warnings: string[]
  local: LocalState
}

export async function writeState(path: string, state: CollectState): Promise<void> {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 })
  await writeFile(path, JSON.stringify(state), { mode: 0o600 })
}

export async function readState(path: string): Promise<CollectState | undefined> {
  try {
    const s = JSON.parse(await readFile(path, 'utf8')) as CollectState
    return s.v === STATE_VERSION ? s : undefined
  } catch {
    return undefined
  }
}

export async function removeState(path: string): Promise<void> {
  await rm(path, { force: true })
}
