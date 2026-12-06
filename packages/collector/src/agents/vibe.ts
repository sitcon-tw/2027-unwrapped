// Mistral Vibe adapter (mistralai/mistral-vibe, `vibe`).
//
// Session logs live in <vibeHome>/logs/session, where vibeHome is $VIBE_HOME or ~/.vibe (a
// custom config `session_logging.save_dir` is not followed).
//
// Legacy layout: session_<YYYYMMDD>_<HHMMSS>_<id>/ with meta.json {session_id, start_time,
// end_time, model | config.active_model, environment.working_directory} and messages.jsonl of
// OpenAI-style messages {role, content, tool_calls?, message_id, injected?, model?}. Messages
// carry no timestamps, so events are spread evenly between start_time and end_time in file
// order. Human: role 'user' and not `injected`. Reply: role 'assistant'. Tools:
// tool_calls[].function.name. Messages are deduplicated on message_id, since a continued session
// repeats its parent's history.
//
// Unified store (Vibe 2.26+): unified/<sessionId>/CURRENT names a generation whose
// manifest.json lists content-addressed chunks/<sha256>.json (arrays of history entries) and a
// journal segment of projection deltas that is replayed on top (append/replace/remove entry,
// set_history_entries, projection_advanced). Digests are not verified. Entries are {type:
// message|reasoning|effect|checkpoint|notice, role, id, turnId, content, userDisplayContent?,
// createdAt (ms), detail?: {toolName, kind}, state?: {status}}. Human: message entries with role
// 'user' (text from userDisplayContent when present). Reply: message entries with role
// 'assistant', model from runtime-state.json session_metadata.active_model. Tools: effect
// entries, detail.toolName. Interrupt: a cancelled effect (one per turn). runtime-state.json
// identity.kind 'subagent' marks a non-human session. Entries are deduplicated on id across
// sessions, since forks copy them.
//
// Bare slash commands are dropped. Vibe has no persisted plan-mode flag that could be
// confirmed, so `plan` stays false. Never read: tool arguments and results, reasoning, tool
// role messages, system prompts, titles, effect input/output.

import { join } from 'node:path'

import { AGENT } from '../dicts'
import { lines, parseLine } from '../jsonl'
import type { CollectContext } from '../modules/types'
import { machineOffset } from '../time'
import type { AgentAdapter, AgentEvent, AgentSession, AgentSourceData } from './types'
import { arr, list, readJson, rec, type Rec, Seen, str, when } from './util'

const DROP_KEYS = new Set([
  'arguments',
  'reasoning_content',
  'input',
  'output',
  'outputText',
  'structured_content',
  'structuredContent',
  'summary',
  'title',
  'title_source',
  'encrypted_content',
  'api_key',
  'system_prompt',
  'plugins',
  'skills',
])

/** Roles whose content is never needed (tool output, system prompts). */
const DROP_ROLES = new Set(['tool', 'system'])

const reviver = (key: string, value: unknown): unknown => {
  if (DROP_KEYS.has(key)) return undefined
  const r = rec(value)
  if (r && typeof r.role === 'string' && DROP_ROLES.has(r.role) && r.type === undefined)
    return { role: r.role }
  if (r && r.type === 'reasoning') return { type: 'reasoning', id: r.id }
  return value
}

function recs(v: unknown): Rec[] {
  return arr(v).flatMap((e) => {
    const r = rec(e)
    return r ? [r] : []
  })
}

/** A bare slash command (`/model`, `/clear foo`), not a path like /Users/x. */
const SLASH = /^\/[a-z][\w:-]*(\s|$)/i

function text(v: unknown): string | undefined {
  if (typeof v === 'string') return v
  const out: string[] = []
  for (const p of arr(v)) {
    const r = rec(p)
    if (typeof r?.text === 'string' && (r.type === undefined || r.type === 'text')) out.push(r.text)
  }
  return out.length ? out.join('') : undefined
}

function typed(t: string | undefined): t is string {
  return t !== undefined && t.trim() !== '' && !SLASH.test(t.trim())
}

interface Shared {
  sessions: Seen
  messages: Seen
  entries: Seen
  cwds: Set<string>
}

async function readLegacy(
  dir: string,
  name: string,
  seen: Shared,
): Promise<AgentSession | undefined> {
  const meta = rec(await readJson(join(dir, 'meta.json'), reviver)) ?? {}
  const id = str(meta.session_id) ?? name
  if (!seen.sessions.first(id)) return undefined
  const cwd = str(meta.working_dir) ?? str(rec(meta.environment)?.working_directory)
  if (cwd) seen.cwds.add(cwd)
  const start = when(meta.start_time)
  if (!start) return undefined
  const end = when(meta.end_time) ?? start
  const metaModel = str(meta.model) ?? str(rec(meta.config)?.active_model)
  const msgs: Rec[] = []
  for await (const line of lines(join(dir, 'messages.jsonl'))) {
    const r = parseLine(line, reviver)
    if (r) msgs.push(r)
  }
  const session: AgentSession = {
    agent: AGENT.mistralVibe,
    id,
    human: true,
    plan: false,
    events: [],
  }
  const span = Math.max(0, end[0] - start[0])
  msgs.forEach((m, i) => {
    if (!seen.messages.first(str(m.message_id))) return
    const at = start[0] + (msgs.length > 1 ? Math.round((span * i) / (msgs.length - 1)) : 0)
    // An explicit ISO offset is the person's; otherwise this machine's offset at that instant.
    const offset =
      typeof meta.start_time === 'string' && !/z$/i.test(meta.start_time)
        ? start[1]
        : machineOffset(at)
    const ev = (e: AgentEvent) => session.events.push(e)
    if (m.role === 'user') {
      const t = text(m.content)
      if (m.injected !== true && typed(t)) ev({ kind: 'human', at, offset, text: t })
    } else if (m.role === 'assistant') {
      ev({ kind: 'reply', at, offset, model: str(m.model) ?? metaModel ?? '' })
      for (const c of arr(m.tool_calls)) {
        const n = str(rec(rec(c)?.function)?.name)
        if (n) ev({ kind: 'tool', at, offset, name: n })
      }
    }
  })
  return session
}

/** The unified store's history entries: the generation's chunks advanced by its journal. */
async function unifiedEntries(dir: string): Promise<{ entries: Rec[]; gen: string } | undefined> {
  const current = rec(await readJson(join(dir, 'CURRENT')))
  const gen = str(current?.generation)
  if (!gen || !/^[\w.-]+$/.test(gen)) return undefined
  const genDir = join(dir, 'generations', gen)
  const manifest = rec(await readJson(join(genDir, 'manifest.json')))
  if (!manifest) return undefined
  let entries: Rec[] = []
  const chunks = rec(manifest.projection_state)?.chunks
  if (Array.isArray(chunks)) {
    for (const c of chunks) {
      if (typeof c !== 'string' || !/^[0-9a-f]{64}$/.test(c)) return undefined
      for (const e of arr(await readJson(join(dir, 'chunks', `${c}.json`), reviver))) {
        const r = rec(e)
        if (r) entries.push(r)
      }
    }
  } else {
    const ps = rec(await readJson(join(genDir, 'projection-state.json'), reviver))
    entries = recs(rec(rec(rec(ps?.snapshot)?.history))?.entries)
  }
  const segment = str(rec(manifest.recovery_journal_segment)?.path)
  if (segment && /^journal\/[0-9]{16}\.jsonl$/.test(segment)) {
    for await (const line of lines(join(dir, segment))) {
      const r = parseLine(line, reviver)
      const p = rec(r?.payload)
      if (!r || !p) continue
      if (r.type === 'projection_advanced') {
        entries = recs(rec(rec(p.snapshot)?.history)?.entries)
        continue
      }
      if (r.type !== 'projection_delta' && r.type !== 'session_relocated') continue
      for (const o of arr(p.delta)) {
        const op = rec(o)
        const entry = rec(op?.entry)
        const at = entries.findIndex((e) => e.id === op?.id)
        switch (op?.op) {
          case 'append_entry':
            if (entry) entries.push(entry)
            break
          case 'replace_entry':
            if (entry && at >= 0) entries[at] = entry
            break
          case 'remove_entry':
            if (at >= 0) entries.splice(at, 1)
            break
          case 'set_history_entries':
            entries = recs(op.entries)
            break
        }
      }
    }
  }
  return { entries, gen: genDir }
}

async function readUnified(
  dir: string,
  name: string,
  seen: Shared,
): Promise<AgentSession | undefined> {
  if (!seen.sessions.first(name)) return undefined
  const u = await unifiedEntries(dir)
  if (!u) return undefined
  const runtime = rec(await readJson(join(u.gen, 'runtime-state.json'), reviver))
  const meta = rec(runtime?.session_metadata)
  const cwd = str(meta?.cwd)
  if (cwd) seen.cwds.add(cwd)
  const model = str(meta?.active_model) ?? ''
  const session: AgentSession = {
    agent: AGENT.mistralVibe,
    id: name,
    human: rec(runtime?.identity)?.kind !== 'subagent',
    plan: false,
    events: [],
  }
  const cancelledTurns = new Set<string>()
  for (const e of u.entries) {
    if (!seen.entries.first(str(e.id))) continue
    const w = when(e.createdAt)
    if (!w) continue
    const [at, offset] = w
    if (e.type === 'message' && e.role === 'user') {
      if (!session.human) continue
      const display = rec(e.userDisplayContent)
      const t = text(display?.content) ?? text(e.content) ?? str(e.text)
      if (typed(t)) session.events.push({ kind: 'human', at, offset, text: t })
    } else if (e.type === 'message' && e.role === 'assistant') {
      session.events.push({ kind: 'reply', at, offset, model })
    } else if (e.type === 'effect') {
      const d = rec(e.detail)
      const n = str(d?.toolName) || str(d?.kind)
      if (n) session.events.push({ kind: 'tool', at, offset, name: n })
      const turn = str(e.turnId) ?? str(e.id) ?? ''
      if (rec(e.state)?.status === 'cancelled' && !cancelledTurns.has(turn)) {
        cancelledTurns.add(turn)
        session.events.push({ kind: 'interrupt', at, offset })
      }
    }
  }
  return session
}

export function vibeRoot(ctx: CollectContext): string {
  return ctx.env.VIBE_HOME || join(ctx.home, '.vibe')
}

export const mistralVibe: AgentAdapter = {
  agent: AGENT.mistralVibe,
  async read(ctx): Promise<AgentSourceData> {
    const seen: Shared = {
      sessions: new Seen(),
      messages: new Seen(),
      entries: new Seen(),
      cwds: ctx.agentCwds,
    }
    const sessions: AgentSession[] = []
    const base = join(vibeRoot(ctx), 'logs', 'session')
    for (const d of await list(join(base, 'unified'))) {
      if (!d.dir) continue
      try {
        const s = await readUnified(d.path, d.name, seen)
        if (s) sessions.push(s)
      } catch {
        ctx.warn('other', 'Mistral Vibe sessions could not be read')
      }
    }
    for (const d of await list(base)) {
      if (!d.dir || d.name === 'unified') continue
      try {
        const s = await readLegacy(d.path, d.name, seen)
        if (s) sessions.push(s)
      } catch {
        ctx.warn('other', 'Mistral Vibe sessions could not be read')
      }
    }
    return { sessions, history: [] }
  },
}
