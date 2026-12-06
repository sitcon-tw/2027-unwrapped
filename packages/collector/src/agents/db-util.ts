// Small helpers shared by the SQLite-backed CLI adapters (opencode, Kilo, Crush, Goose, Amazon Q,
// Kiro, Warp).

import { realpath } from 'node:fs/promises'

import type { CollectContext } from '../modules/types'
import { type Backend, text, type Value } from '../sqlite'
import { when } from './util'

/**
 * SQLite backend for openDb. `UNWRAPPED_SQLITE_BACKEND` ('file' | 'node') forces one backend so
 * tests can run every adapter through the pure-TS fallback reader too; unset means 'auto'.
 */
export function sqliteBackend(ctx: CollectContext): Backend {
  const v = ctx.env.UNWRAPPED_SQLITE_BACKEND
  return v === 'file' || v === 'node' ? v : 'auto'
}

/** A TEXT/BLOB column parsed as any JSON value (objects and arrays), or undefined. */
export function parseJson(
  v: Value | undefined | string,
  reviver?: (key: string, value: unknown) => unknown,
): unknown {
  const s = typeof v === 'string' ? v : text(v)
  if (!s || (s[0] !== '{' && s[0] !== '[')) return undefined
  try {
    return JSON.parse(s, reviver) as unknown
  } catch {
    return undefined
  }
}

/**
 * `when()` for SQLite `CURRENT_TIMESTAMP`-style strings ("YYYY-MM-DD HH:MM:SS[.fff]"), which
 * are UTC without a marker; other values go to `when()` unchanged.
 */
export function whenSql(v: unknown): [number, number] | undefined {
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/.test(v))
    return when(v.replace(' ', 'T') + 'Z')
  return when(v)
}

/** Real path of a file, or the path itself when it cannot be resolved. */
export async function real(path: string): Promise<string> {
  try {
    return await realpath(path)
  } catch {
    return path
  }
}
