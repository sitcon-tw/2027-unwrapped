import { readdir, rm, rmdir } from 'node:fs/promises'
import { join } from 'node:path'

export interface OutPaths {
  dir: string
  state: string
  sc42: string
  tasks: string
  labels: string
}

/** Everything the collector writes lives in ~/.sitcon-unwrapped. */
export function outPaths(home: string): OutPaths {
  const dir = join(home, '.sitcon-unwrapped')
  return {
    dir,
    state: join(dir, 'state.json'),
    sc42: join(dir, 'sc42.txt'),
    tasks: join(dir, 'tasks'),
    labels: join(dir, 'labels'),
  }
}

/** Delete the temporary files between collect and finalize: state.json, tasks/ and labels/. */
export async function removeTemporary(p: OutPaths): Promise<void> {
  await rm(p.state, { force: true })
  await rm(p.tasks, { recursive: true, force: true })
  await rm(p.labels, { recursive: true, force: true })
}

export interface CleanResult {
  /** Names (relative to ~/.sitcon-unwrapped) that existed and were removed. */
  removed: string[]
  /** sc42.txt was kept. */
  keptString: boolean
}

async function exists(dir: string): Promise<string[]> {
  try {
    return await readdir(dir)
  } catch {
    return []
  }
}

/**
 * `unwrapped clean`: remove the temporary files; with `all`, also sc42.txt and the folder when it
 * is empty afterwards.
 */
export async function runClean(home: string, all: boolean): Promise<CleanResult> {
  const p = outPaths(home)
  const before = new Set(await exists(p.dir))
  await removeTemporary(p)
  const removed = ['state.json', 'tasks', 'labels'].filter((n) => before.has(n))
  if (all) {
    await rm(p.sc42, { force: true })
    if (before.has('sc42.txt')) removed.push('sc42.txt')
    if ((await exists(p.dir)).length === 0) await rmdir(p.dir).catch(() => undefined)
  }
  return { removed, keptString: !all && before.has('sc42.txt') }
}
