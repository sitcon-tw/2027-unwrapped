// Text sources the leak scan reads besides the typed messages (ctx.shared.humanMessages):
//
// - tool results the agent read: Claude Code `tool_result` content blocks, Codex
//   `function_call_output` / `custom_tool_call_output`;
// - raw shell history lines (fish, zsh, bash).
//
// Everything is streamed line by line and handed to a callback one block at a time; nothing is
// kept. Blocks over MAX_SCAN_CHARS are skipped. The forbidden Claude Code fields (toolUseResult
// and friends) are dropped by the same reviver the agent adapter uses.

import { readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'

import { claudeRoot, FORBIDDEN_KEYS } from '../agents/claude'
import { codexRoot } from '../agents/codex'
import { lines, parseLine } from '../jsonl'
import type { CollectContext } from '../modules/types'
import { machineOffset, toEpoch } from '../time'
import { MAX_SCAN_CHARS } from './rules'

export interface TextBlock {
  text: string
  /** Epoch seconds, when known. */
  at: number | undefined
  offset: number
}

type Rec = Record<string, unknown>
type Sink = (b: TextBlock) => void

const reviver = (key: string, value: unknown): unknown =>
  FORBIDDEN_KEYS.has(key) ? undefined : value

async function entries(dir: string): Promise<{ name: string; dir: boolean; file: boolean }[]> {
  try {
    const list = await readdir(dir, { withFileTypes: true })
    return list
      .map((e) => ({ name: e.name, dir: e.isDirectory(), file: e.isFile() }))
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  } catch {
    return []
  }
}

function blockText(content: unknown): string[] {
  if (typeof content === 'string') return [content]
  if (!Array.isArray(content)) return []
  const out: string[] = []
  for (const c of content) {
    if (c && typeof c === 'object' && (c as Rec).type === 'text') {
      const t = (c as Rec).text
      if (typeof t === 'string') out.push(t)
    }
  }
  return out
}

function emit(sink: Sink, text: string, at: number | undefined): void {
  if (text.length === 0 || text.length > MAX_SCAN_CHARS) return
  sink({ text, at, offset: at === undefined ? 0 : machineOffset(at) })
}

async function claudeFile(path: string, seen: Set<string>, sink: Sink): Promise<void> {
  for await (const line of lines(path)) {
    // cheap prefilter: only user records that carry a tool_result block
    if (!line.includes('"tool_result"') || !line.startsWith('{"')) continue
    const r = parseLine(line, reviver)
    if (!r || r.type !== 'user') continue
    const uuid = typeof r.uuid === 'string' ? r.uuid : undefined
    if (uuid) {
      if (seen.has(uuid)) continue
      seen.add(uuid)
    }
    const content = (r.message as Rec | undefined)?.content
    if (!Array.isArray(content)) continue
    const at = toEpoch(r.timestamp)
    for (const b of content) {
      if (!b || typeof b !== 'object' || (b as Rec).type !== 'tool_result') continue
      for (const t of blockText((b as Rec).content)) emit(sink, t, at)
    }
  }
}

/** Claude Code tool results (sessions and subagents). */
export async function claudeToolResults(ctx: CollectContext, sink: Sink): Promise<void> {
  const root = join(claudeRoot(ctx), 'projects')
  const seen = new Set<string>()
  for (const project of await entries(root)) {
    if (!project.dir) continue
    const pdir = join(root, project.name)
    const list = await entries(pdir)
    for (const f of list)
      if (f.file && f.name.endsWith('.jsonl')) await claudeFile(join(pdir, f.name), seen, sink)
    for (const d of list) {
      if (!d.dir) continue
      const sub = join(pdir, d.name, 'subagents')
      for (const f of await entries(sub))
        if (f.file && f.name.endsWith('.jsonl')) await claudeFile(join(sub, f.name), seen, sink)
    }
  }
}

async function rollouts(dir: string, depth: number, out: string[]): Promise<void> {
  for (const e of await entries(dir)) {
    const p = join(dir, e.name)
    if (e.dir && depth > 0) await rollouts(p, depth - 1, out)
    else if (e.file && e.name.startsWith('rollout-') && e.name.endsWith('.jsonl')) out.push(p)
  }
}

/** Codex tool outputs. */
export async function codexToolResults(ctx: CollectContext, sink: Sink): Promise<void> {
  const root = codexRoot(ctx)
  const files: string[] = []
  await rollouts(join(root, 'sessions'), 3, files)
  await rollouts(join(root, 'archived_sessions'), 0, files)
  const seen = new Set<string>()
  for (const f of files) {
    for await (const line of lines(f)) {
      if (!line.includes('_output"')) continue
      const r = parseLine(line)
      if (!r || r.type !== 'response_item') continue
      const p = (r.payload ?? {}) as Rec
      if (p.type !== 'function_call_output' && p.type !== 'custom_tool_call_output') continue
      const id = typeof p.call_id === 'string' ? p.call_id : undefined
      if (id) {
        if (seen.has(id)) continue
        seen.add(id)
      }
      const at = toEpoch(r.timestamp)
      const out = p.output
      if (typeof out === 'string') emit(sink, out, at)
      else if (out && typeof out === 'object') {
        const o = out as Rec
        if (typeof o.content === 'string') emit(sink, o.content, at)
        else for (const t of blockText(o.content)) emit(sink, t, at)
      }
    }
  }
}

async function mtime(path: string): Promise<number | undefined> {
  try {
    return Math.floor((await stat(path)).mtimeMs / 1000)
  } catch {
    return undefined
  }
}

/**
 * Raw shell history lines with their time. Lines without a timestamp (bash without #epoch
 * lines) take the history file's modification time.
 */
export async function shellLines(ctx: CollectContext, sink: Sink): Promise<void> {
  const fish = join(
    ctx.env.XDG_DATA_HOME ?? join(ctx.home, '.local', 'share'),
    'fish',
    'fish_history',
  )
  const zdot = ctx.env.ZDOTDIR ?? ctx.home
  const zsh = [join(zdot, '.zsh_history'), join(zdot, '.zhistory'), join(ctx.home, '.histfile')]
  const bash = join(ctx.home, '.bash_history')

  // fish: "- cmd: <command>" then "  when: <epoch>"
  {
    let cmd: string | undefined
    const flush = (at: number | undefined) => {
      if (cmd !== undefined) emit(sink, cmd, at)
      cmd = undefined
    }
    const fallback = await mtime(fish)
    for await (const line of lines(fish)) {
      if (line.startsWith('- cmd: ')) {
        flush(fallback)
        cmd = line.slice(7).replace(/\\n/g, '\n').replace(/\\\\/g, '\\')
      } else if (line.startsWith('  when: ')) {
        flush(Number(line.slice(8)) || fallback)
      }
    }
    flush(fallback)
  }
  // zsh extended: ": <epoch>:<duration>;<command>", plain lines otherwise
  for (const file of zsh) {
    const fallback = await mtime(file)
    for await (const line of lines(file)) {
      const m = /^: (\d{9,11}):\d+;(.*)$/.exec(line)
      if (m) emit(sink, m[2] ?? '', Number(m[1]))
      else emit(sink, line, fallback)
    }
  }
  // bash: optional "#<epoch>" line before each command
  {
    const fallback = await mtime(bash)
    let at: number | undefined
    for await (const line of lines(bash)) {
      const m = /^#(\d{9,11})$/.exec(line)
      if (m) {
        at = Number(m[1])
        continue
      }
      emit(sink, line, at ?? fallback)
      at = undefined
    }
  }
}
