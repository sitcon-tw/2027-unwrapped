// Kilo Code extension, legacy (pre-v7) task folders.
//
// Before v7 the Kilo Code extension (kilocode.kilo-code, a Roo/Cline fork) wrote Roo-style task
// folders: <VS Code-family>/User/globalStorage/kilocode.kilo-code/tasks/<taskId>/ui_messages.json.
// They are read with the Roo reader (roo.ts). v7 moved to the opencode engine and kilo.db (read
// by opencode.ts `kiloCli`), and its legacy migration imports these folders into kilo.db under
// the session id `ses_migrated_` + sha1(taskId)[0..26] (kilo-vscode legacy-migration
// sessions/lib/ids.ts createSessionID). So every kilo*.db (and $KILO_DB) is opened read-only and
// only the `id` column of session/session_v2 is read; a task whose migrated id is there is
// skipped here, counted once by the kilo.db reader.
//
// Never read: tool inputs and results, prompts in the index, any other kilo.db table or column.

import { createHash } from 'node:crypto'
import { isAbsolute, join } from 'node:path'

import { AGENT } from '../dicts'
import type { CollectContext } from '../modules/types'
import { openDb, text } from '../sqlite'
import { real, sqliteBackend } from './db-util'
import { readRooFamily } from './roo'
import type { AgentAdapter } from './types'
import { exists, list, roots, Seen } from './util'

/** Session id kilo.db gives an imported legacy task (namespace: 'roo' for Roo imports). */
export function migratedSessionId(taskId: string, namespace?: string): string {
  const key = namespace ? `${namespace}:${taskId}` : taskId
  return `ses_migrated_${createHash('sha1').update(key).digest('hex').slice(0, 26)}`
}

/** Session ids in every Kilo database. */
async function kiloSessionIds(ctx: CollectContext): Promise<Set<string>> {
  const ids = new Set<string>()
  const dirs = roots(ctx).data.map((d) => join(d, 'kilo'))
  const paths: string[] = []
  const override = ctx.env.KILO_DB
  if (override)
    paths.push(...(isAbsolute(override) ? [override] : dirs.map((d) => join(d, override))))
  for (const d of dirs)
    for (const e of await list(d))
      if (e.file && /^kilo(-[\w.-]+)?\.db$/.test(e.name)) paths.push(e.path)
  const seen = new Seen()
  for (const p of paths) {
    if (!(await exists(p)) || !seen.first(await real(p))) continue
    const db = await openDb(p, sqliteBackend(ctx))
    if (!db) continue
    try {
      for (const table of ['session', 'session_v2'])
        for (const r of db.rows({ table, columns: ['id'] })) {
          const id = text(r.id)
          if (id) ids.add(id)
        }
    } catch {
      // the kilo.db reader reports unreadable databases
    } finally {
      db.close()
    }
  }
  return ids
}

export const kiloExt: AgentAdapter = {
  agent: AGENT.kiloCode,
  async read(ctx) {
    let migrated = new Set<string>()
    try {
      migrated = await kiloSessionIds(ctx)
    } catch {
      // no kilo.db: read every legacy folder
    }
    return readRooFamily(ctx, 'kilocode.kilo-code', AGENT.kiloCode, 'Kilo Code', (id) =>
      migrated.has(migratedSessionId(id)),
    )
  },
}
