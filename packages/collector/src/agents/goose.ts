// Goose adapter (block/goose).
//
// Data dir: $GOOSE_PATH_ROOT/data, else $XDG_DATA_HOME/goose or ~/.local/share/goose (macOS and
// Linux), %APPDATA%\Block\goose\data (Windows). Sessions live in <data>/sessions/sessions.db;
// legacy <data>/sessions/<id>.jsonl files are imported into the DB on first run and left on
// disk, so a .jsonl is read only when its stem is not a DB session id.
//
// sessions(id, session_type, working_dir, parent_session_id, model_config_json): session_type
// 'user' / 'terminal' / 'gateway' / 'acp' (or unset) without a parent is a human session;
// 'sub_agent', 'scheduled', 'hidden' and children are not. messages(message_id, role,
// content_json, created_timestamp seconds, metadata_json), in insertion order.
// Human prompt: a user message with a text block, no toolResponse, metadata.userVisible not
// false, and no turnContext/compactionSummary (mid-run steers count). Reply: each assistant
// message; model = metadata.inference.resolvedModel || requestedModel, else the session's
// model_config_json.model_name. Tool: toolRequest.toolCall.value.name with the extension prefix
// removed ('developer__shell' -> 'shell'). Goose persists no interrupt and no plan mode.
//
// Never read: tool arguments and results (dropped by the reviver), thinking, images, resources,
// session names/descriptions, recipes, extension data, system prompts, usage_ledger.

import { basename, join } from 'node:path'

import { AGENT } from '../dicts'
import { lines, parseLine } from '../jsonl'
import type { CollectContext } from '../modules/types'
import { json, num, openDb, text } from '../sqlite'
import { parseJson, sqliteBackend, whenSql } from './db-util'
import type { AgentAdapter, AgentSession, AgentSourceData } from './types'
import { arr, list, rec, roots, Seen, str, when, type Rec } from './util'

const FORBIDDEN = new Set([
  'arguments',
  'args',
  'toolResult',
  'result',
  'output',
  'thinking',
  'signature',
  'data',
  'resource',
  'prompt',
  'description',
  'name_override',
  'recipe',
  'msg',
])
const reviver = (key: string, value: unknown): unknown => {
  if (key === 'turnContext' || key === 'compactionSummary') return value == null ? value : true
  return FORBIDDEN.has(key) ? undefined : value
}

const HUMAN_TYPES = new Set(['', 'user', 'terminal', 'gateway', 'acp'])

function dataDirs(ctx: CollectContext): string[] {
  const e = ctx.env
  const xs = [
    e.GOOSE_PATH_ROOT && join(e.GOOSE_PATH_ROOT, 'data'),
    ...roots(ctx).data.map((d) => join(d, 'goose')),
    e.APPDATA && join(e.APPDATA, 'Block', 'goose', 'data'),
    join(ctx.home, 'AppData', 'Roaming', 'Block', 'goose', 'data'),
  ]
  return [...new Set(xs.filter((x): x is string => !!x))]
}

/** Appends the events of one stored message. */
function addMessage(
  s: AgentSession,
  role: string,
  content: unknown,
  meta: Rec | undefined,
  t: [number, number],
  fallbackModel: string,
): void {
  const [at, offset] = t
  const blocks = arr(content)
    .map(rec)
    .filter((b) => !!b)
  if (role === 'user') {
    if (!s.human || meta?.userVisible === false || meta?.turnContext || meta?.compactionSummary)
      return
    if (blocks.some((b) => b.type === 'toolResponse')) return
    const texts = blocks.flatMap((b) => (b.type === 'text' && str(b.text) ? [str(b.text)!] : []))
    if (texts.length) s.events.push({ kind: 'human', at, offset, text: texts.join('\n') })
    return
  }
  if (role !== 'assistant') return
  const inf = rec(meta?.inference)
  const model = str(inf?.resolvedModel) || str(inf?.requestedModel) || fallbackModel
  s.events.push({ kind: 'reply', at, offset, model })
  for (const b of blocks) {
    if (b.type !== 'toolRequest') continue
    const full = str(rec(rec(b.toolCall)?.value)?.name)
    if (!full) continue
    const i = full.indexOf('__')
    s.events.push({ kind: 'tool', at, offset, name: i >= 0 ? full.slice(i + 2) : full })
  }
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
    if (!db.hasTable('sessions') || !db.hasTable('messages')) return
    const sessions = new Map<string, { s: AgentSession; model: string; at?: [number, number] }>()
    for (const r of db.rows({
      table: 'sessions',
      columns: [
        'id',
        'session_type',
        'working_dir',
        'parent_session_id',
        'model_config_json',
        'created_at',
      ],
    })) {
      const id = text(r.id)
      if (!id || !seen.first(id)) continue
      const cwd = text(r.working_dir)
      if (cwd) ctx.agentCwds.add(cwd)
      const human = HUMAN_TYPES.has(text(r.session_type)) && !text(r.parent_session_id)
      sessions.set(id, {
        s: { agent: AGENT.goose, id, human, plan: false, events: [] },
        model: str(json(r.model_config_json, reviver)?.model_name) ?? '',
        at: whenSql(text(r.created_at) || undefined),
      })
    }
    for (const r of db.rows({
      table: 'messages',
      columns: [
        'message_id',
        'session_id',
        'role',
        'content_json',
        'created_timestamp',
        'metadata_json',
      ],
    })) {
      const e = sessions.get(text(r.session_id))
      if (!e) continue
      const mid = text(r.message_id)
      if (mid && !seen.first(`m:${mid}`)) continue
      const t = when(num(r.created_timestamp)) ?? e.at
      if (!t) continue
      addMessage(
        e.s,
        text(r.role),
        parseJson(r.content_json, reviver),
        json(r.metadata_json, reviver),
        t,
        e.model,
      )
    }
    for (const e of sessions.values()) out.push(e.s)
  } catch {
    ctx.warn('other', 'Goose sessions could not be read')
  } finally {
    db.close()
  }
}

/** Legacy <id>.jsonl: line 1 is session metadata, then one message per line. */
async function readLegacy(
  ctx: CollectContext,
  path: string,
  seen: Seen,
  out: AgentSession[],
): Promise<void> {
  const id = basename(path, '.jsonl')
  if (!seen.first(id)) return
  const s: AgentSession = { agent: AGENT.goose, id, human: true, plan: false, events: [] }
  for await (const line of lines(path)) {
    const r = parseLine(line, reviver)
    if (!r) continue
    if (r.role === undefined) {
      const cwd = str(r.working_dir)
      if (cwd) ctx.agentCwds.add(cwd)
      if (r.schedule_id != null || r.parent_session_id != null) s.human = false
      continue
    }
    const t = when(r.created)
    if (!t) continue
    addMessage(s, str(r.role) ?? '', r.content, rec(r.metadata), t, '')
  }
  out.push(s)
}

export const goose: AgentAdapter = {
  agent: AGENT.goose,
  async read(ctx): Promise<AgentSourceData> {
    const out: AgentSession[] = []
    const seen = new Seen()
    for (const dir of dataDirs(ctx)) {
      const sdir = join(dir, 'sessions')
      try {
        await readDb(ctx, join(sdir, 'sessions.db'), seen, out)
        for (const e of await list(sdir)) {
          if (e.file && e.name.endsWith('.jsonl')) await readLegacy(ctx, e.path, seen, out)
        }
      } catch {
        ctx.warn('other', 'Goose sessions could not be read')
      }
    }
    return { sessions: out, history: [] }
  },
}
