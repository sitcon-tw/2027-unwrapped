// Warp adapter (agent mode in the Warp terminal; closed source, format from agentsview).
//
// Database warp.sqlite in:
//   Linux   $XDG_STATE_HOME or ~/.local/state, warp-terminal[-<channel>]/
//   Windows %LOCALAPPDATA%\warp\Warp[<channel>]\data\
//
// Not read on macOS: there the database sits in Warp's app-group container
// (~/Library/Group Containers/2BBY89MBSN.dev.warp/...), and since macOS 15 touching another
// app's group container makes the system ask the person "would like to access data from other
// apps" in the middle of the run.
//
// ai_queries(exchange_id, conversation_id, start_ts UTC "YYYY-MM-DD HH:MM:SS[.fff]", input JSON
// [{"Query":{"text", "context"}}], model_id, working_directory): one row per model exchange, so
// each row is one reply (model = model_id); a row whose Query.text is non-empty is also a typed
// prompt, the rest are follow-up steps of the agent loop.
//
// Warp stores no per-call tool records, only per-conversation counts in
// agent_conversations.conversation_data.conversation_usage_metadata.tool_usage_metadata
// (<tool>_stats.count). Those are emitted as that many `tool` events named <tool> (e.g.
// run_command, read_files, grep, apply_file_diff, call_mcp_tool, suggest_plan), all stamped with
// the conversation's last_modified_at, so tool totals are right but their times are approximate.
// A conversation with suggest_plan / suggest_create_plan calls counts as plan mode. Warp records
// no interrupts.
//
// Never read: query context (attached blocks, files), outputs, conversation tasks/messages, and
// every other table of warp.sqlite (blocks, commands, settings, ...).

import { join } from 'node:path'

import { AGENT } from '../dicts'
import type { CollectContext } from '../modules/types'
import { openDb, text } from '../sqlite'
import { parseJson, real, sqliteBackend, whenSql } from './db-util'
import type { AgentAdapter, AgentSession, AgentSourceData } from './types'
import { arr, exists, list, rec, roots, Seen, str } from './util'

const reviver = (key: string, value: unknown): unknown =>
  key === 'context' ||
  key === 'output' ||
  key === 'tasks' ||
  key === 'task' ||
  key === 'messages' ||
  key === 'todo_lists' ||
  key === 'summary'
    ? undefined
    : value

/** Upper bound on events emitted from one aggregate count. */
const MAX_COUNT = 100_000

async function dbPaths(ctx: CollectContext): Promise<string[]> {
  const h = ctx.home
  const out: string[] = []
  for (const s of roots(ctx).state)
    for (const e of await list(s)) if (e.dir && e.name.startsWith('warp-terminal')) out.push(e.path)
  for (const l of [ctx.env.LOCALAPPDATA, join(h, 'AppData', 'Local')]) {
    if (!l) continue
    for (const e of await list(join(l, 'warp')))
      if (e.dir && e.name.startsWith('Warp')) out.push(join(e.path, 'data'))
  }
  return out.map((d) => join(d, 'warp.sqlite'))
}

async function readDb(
  ctx: CollectContext,
  path: string,
  seen: Seen,
  out: AgentSession[],
): Promise<void> {
  const db = await openDb(path, sqliteBackend(ctx))
  if (!db) return
  try {
    const sessions = new Map<string, AgentSession>()
    const session = (id: string) => {
      let s = sessions.get(id)
      if (!s) {
        s = { agent: AGENT.warp, id, human: true, plan: false, events: [] }
        sessions.set(id, s)
      }
      return s
    }
    const skip = new Set<string>()
    const rows: { cid: string; ts: string; t: [number, number]; text: string; model: string }[] = []
    for (const r of db.rows({
      table: 'ai_queries',
      columns: [
        'exchange_id',
        'conversation_id',
        'start_ts',
        'input',
        'model_id',
        'working_directory',
      ],
    })) {
      const cid = text(r.conversation_id)
      if (!cid || skip.has(cid)) continue
      if (!sessions.has(cid) && !seen.first(cid)) {
        skip.add(cid)
        continue
      }
      session(cid)
      const cwd = text(r.working_directory)
      if (cwd) ctx.agentCwds.add(cwd)
      const ts = text(r.start_ts)
      const t = whenSql(ts)
      if (!t) continue
      let q = ''
      for (const item of arr(parseJson(r.input, reviver))) {
        const tx = str(rec(rec(item)?.Query)?.text)
        if (tx?.trim()) q = q ? `${q}\n${tx}` : tx
      }
      rows.push({ cid, ts, t, text: q, model: text(r.model_id) })
    }
    rows.sort((a, b) => a.t[0] - b.t[0] || (a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0))
    for (const r of rows) {
      const s = session(r.cid)
      const [at, offset] = r.t
      if (r.text) s.events.push({ kind: 'human', at, offset, text: r.text })
      s.events.push({ kind: 'reply', at, offset, model: r.model })
    }
    for (const r of db.rows({
      table: 'agent_conversations',
      columns: ['conversation_id', 'conversation_data', 'last_modified_at'],
    })) {
      const cid = text(r.conversation_id)
      if (!cid || skip.has(cid)) continue
      if (!sessions.has(cid) && !seen.first(cid)) continue
      const t = whenSql(text(r.last_modified_at))
      const stats = rec(
        rec(rec(parseJson(r.conversation_data, reviver))?.conversation_usage_metadata)
          ?.tool_usage_metadata,
      )
      if (!stats) continue
      const s = session(cid)
      for (const [k, v] of Object.entries(stats)) {
        const m = /^(\w+)_stats$/.exec(k)
        const n = rec(v)?.count
        if (!m || typeof n !== 'number' || !(n > 0)) continue
        if (m[1] === 'suggest_plan' || m[1] === 'suggest_create_plan') s.plan = true
        if (!t) continue
        for (let i = 0; i < Math.min(Math.floor(n), MAX_COUNT); i++)
          s.events.push({ kind: 'tool', at: t[0], offset: t[1], name: m[1]! })
      }
    }
    out.push(...sessions.values())
  } catch {
    ctx.warn('other', 'Warp sessions could not be read')
  } finally {
    db.close()
  }
}

export const warp: AgentAdapter = {
  agent: AGENT.warp,
  async read(ctx): Promise<AgentSourceData> {
    const out: AgentSession[] = []
    const seen = new Seen()
    const seenDb = new Seen()
    try {
      for (const p of await dbPaths(ctx)) {
        if (!(await exists(p)) || !seenDb.first(await real(p))) continue
        await readDb(ctx, p, seen, out)
      }
    } catch {
      ctx.warn('other', 'Warp sessions could not be read')
    }
    return { sessions: out, history: [] }
  },
}
