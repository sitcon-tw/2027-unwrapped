// Shared helpers for agent adapters: where apps keep data on each OS, directory walks, whole-file
// JSON reads with a reviver, and small value coercions. Every helper swallows I/O errors; the
// adapter decides what to warn about.

import { readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'

import { MAX_FILE_BYTES } from '../jsonl'
import type { CollectContext } from '../modules/types'
import { isoOffset, machineOffset, toEpoch } from '../time'

export type Rec = Record<string, unknown>

export function str(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined
}

export function rec(v: unknown): Rec | undefined {
  return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Rec) : undefined
}

export function arr(v: unknown): unknown[] {
  return Array.isArray(v) ? v : []
}

/**
 * Candidate data roots, every OS at once: the collector runs on one machine, and checking a
 * directory that does not exist is free, so adapters list all the places an app might write.
 */
export function roots(ctx: CollectContext) {
  const h = ctx.home
  const e = ctx.env
  const uniq = (xs: (string | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x))]
  return {
    /** XDG data home: $XDG_DATA_HOME, ~/.local/share. */
    data: uniq([e.XDG_DATA_HOME, join(h, '.local', 'share')]),
    /** XDG state home. */
    state: uniq([e.XDG_STATE_HOME, join(h, '.local', 'state')]),
    /** Per-user application config: macOS Application Support, XDG config, Windows roaming. */
    config: uniq([
      join(h, 'Library', 'Application Support'),
      e.XDG_CONFIG_HOME,
      join(h, '.config'),
      e.APPDATA,
      join(h, 'AppData', 'Roaming'),
    ]),
    /** Per-user application data: macOS Application Support, XDG data, Windows local. */
    local: uniq([
      join(h, 'Library', 'Application Support'),
      e.XDG_DATA_HOME,
      join(h, '.local', 'share'),
      e.LOCALAPPDATA,
      join(h, 'AppData', 'Local'),
    ]),
  }
}

export interface Entry {
  name: string
  path: string
  dir: boolean
  file: boolean
}

/** Directory entries sorted by name; [] when unreadable. */
export async function list(dir: string): Promise<Entry[]> {
  try {
    const entries = await readdir(dir, { withFileTypes: true })
    return entries
      .map((e) => ({
        name: e.name,
        path: join(dir, e.name),
        dir: e.isDirectory(),
        file: e.isFile(),
      }))
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  } catch {
    return []
  }
}

/** Files under `dir` (at most `depth` levels down) whose name passes `keep`, sorted by path. */
export async function walk(
  dir: string,
  depth: number,
  keep: (name: string) => boolean,
  out: string[] = [],
): Promise<string[]> {
  for (const e of await list(dir)) {
    if (e.dir && depth > 0) await walk(e.path, depth - 1, keep, out)
    else if (e.file && keep(e.name)) out.push(e.path)
  }
  return out
}

export async function exists(path: string): Promise<boolean> {
  try {
    await stat(path)
    return true
  } catch {
    return false
  }
}

/** Parse a whole JSON file (≤ 50 MB). `reviver` drops fields the adapter must never read. */
export async function readJson(
  path: string,
  reviver?: (key: string, value: unknown) => unknown,
  max = MAX_FILE_BYTES,
): Promise<unknown> {
  try {
    const s = await stat(path)
    if (!s.isFile() || s.size > max) return undefined
    return JSON.parse(await readFile(path, 'utf8'), reviver) as unknown
  } catch {
    return undefined
  }
}

/** A reviver that drops the given keys wherever they appear. */
export function dropKeys(keys: readonly string[]): (key: string, value: unknown) => unknown {
  const set = new Set(keys)
  return (key, value) => (set.has(key) ? undefined : value)
}

/**
 * [epoch seconds, offset minutes]: an ISO string's explicit ±hh:mm offset when it has one, else
 * this machine's (a trailing Z only says the log stores UTC, not where the person was).
 */
export function when(v: unknown): [number, number] | undefined {
  const at = toEpoch(v)
  if (at === undefined) return undefined
  const own = typeof v === 'string' && !/z$/i.test(v) ? isoOffset(v) : undefined
  return [at, own ?? machineOffset(at)]
}

/** Seen-set: true the first time a key is offered, false after (undefined keys always pass). */
export class Seen {
  private s = new Set<string>()
  first(key: string | undefined): boolean {
    if (key === undefined || key === '') return true
    if (this.s.has(key)) return false
    this.s.add(key)
    return true
  }
}
