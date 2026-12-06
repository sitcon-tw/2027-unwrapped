// Aider adapter (Aider-AI/aider).
//
// Aider has no global index: it writes .aider.chat.history.md and .aider.input.history at the
// git root of each repo (else the cwd). This adapter looks in every working directory other
// adapters found (ctx.agentCwds, so it must run after them) and their enclosing git roots, in
// each of ctx.roots, and in ctx.home. It never walks the disk. AIDER_CHAT_HISTORY_FILE /
// AIDER_INPUT_HISTORY_FILE override the file names (absolute: one extra pair of files).
//
// .aider.input.history (prompt_toolkit): `# 2026-12-07 10:11:12.123456` then `+line`s, one entry
// per prompt in local time without a zone (read with this machine's offset for that time). It
// gives the prompt text and time. .aider.chat.history.md: `# aider chat started at <local ts>`
// opens a session; `#### ` lines are what was typed (prompts and commands, in the same order as
// the input history); `> ` lines are tool output, including `> Model: <id> with <fmt> edit
// format` / `> Main model: …`; unprefixed text is the assistant's reply. Input entries are
// assigned to the chat session that started last before them, and the k-th entry of a session
// is matched with its k-th `#### ` prompt to time replies.
//
// Slash commands (`/add`, `/run`, …) and `!cmd` are not prompts. `/ask <text>`, `/architect
// <text>` and `/code <text>` are prompts (the command is stripped); /ask and /architect, a bare
// /ask or /architect, `/chat-mode ask|architect`, or an ask/architect edit format set plan.
// `^C KeyboardInterrupt` in the output is an interrupt. Aider has no tool calls.
//
// Never read: the reply text (only its presence), tool output beyond the model announcement,
// .aider.llm.history.

import { realpath } from 'node:fs/promises'
import { dirname, isAbsolute, join } from 'node:path'

import { AGENT } from '../dicts'
import { lines } from '../jsonl'
import type { CollectContext } from '../modules/types'
import { machineOffset } from '../time'
import type { AgentAdapter, AgentEvent, AgentSession, AgentSourceData } from './types'
import { exists, Seen } from './util'

const CHAT_FILE = '.aider.chat.history.md'
const INPUT_FILE = '.aider.input.history'

/** Sessions without a chat log are split where prompts are this far apart. */
const GAP_SECONDS = 6 * 3600

/** [epoch, offset] of a local wall-clock time on this machine. */
export function localEpoch(
  y: number,
  mo: number,
  d: number,
  h: number,
  mi: number,
  s: number,
): [number, number] {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s) / 1000
  let at = guess - machineOffset(guess) * 60
  const off = machineOffset(at)
  at = guess - off * 60
  return [at, machineOffset(at)]
}

const TS = /(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d):(\d\d)/

function parseTs(s: string): [number, number] | undefined {
  const m = TS.exec(s)
  if (!m) return undefined
  const n = m.slice(1, 7).map(Number) as [number, number, number, number, number, number]
  return localEpoch(...n)
}

export interface InputEntry {
  at: number
  offset: number
  text: string
}

async function readInput(path: string): Promise<InputEntry[]> {
  const out: InputEntry[] = []
  let cur: { at: number; offset: number; parts: string[] } | undefined
  const flush = () => {
    if (cur) out.push({ at: cur.at, offset: cur.offset, text: cur.parts.join('\n') })
    cur = undefined
  }
  for await (const line of lines(path)) {
    if (line.startsWith('# ')) {
      flush()
      const t = parseTs(line)
      if (t) cur = { at: t[0], offset: t[1], parts: [] }
    } else if (line.startsWith('+') && cur) cur.parts.push(line.slice(1))
  }
  flush()
  return out
}

type ChatItem =
  { kind: 'prompt'; text: string } | { kind: 'reply'; model: string } | { kind: 'interrupt' }

interface ChatSession {
  label: string
  start: [number, number]
  items: ChatItem[]
  plan: boolean
}

const STARTED = /^# aider chat started at (.+)$/
const MODEL = /^> (?:Main )?[Mm]odel: (\S+) with (\S+) edit format/
const INTERRUPT = /\^C KeyboardInterrupt/

async function readChat(path: string): Promise<ChatSession[]> {
  const out: ChatSession[] = []
  let cur: ChatSession | undefined
  let model = ''
  let replied = true
  let prevPrompt = false
  for await (const line of lines(path)) {
    const wasPrompt = prevPrompt
    prevPrompt = false
    const s = STARTED.exec(line)
    if (s?.[1]) {
      const t = parseTs(s[1])
      if (t) {
        cur = { label: s[1], start: t, items: [], plan: false }
        out.push(cur)
        replied = true
      }
      continue
    }
    if (!cur) continue
    if (line.startsWith('####')) {
      // A multi-line prompt is consecutive `#### ` lines (each but the last ends in two spaces).
      const text = line.replace(/^####\s?/, '')
      const last = cur.items[cur.items.length - 1]
      if (wasPrompt && last?.kind === 'prompt')
        last.text = `${last.text.replace(/ {2}$/, '')}\n${text}`
      else cur.items.push({ kind: 'prompt', text })
      replied = false
      prevPrompt = true
      continue
    }
    if (line.startsWith('>')) {
      const m = MODEL.exec(line)
      if (m?.[1]) {
        model = m[1]
        if (m[2] === 'ask' || m[2] === 'architect') cur.plan = true
      }
      if (INTERRUPT.test(line)) cur.items.push({ kind: 'interrupt' })
      continue
    }
    if (INTERRUPT.test(line)) {
      cur.items.push({ kind: 'interrupt' })
      continue
    }
    if (line.trim() === '') continue
    // Assistant text: one reply per prompt, however many lines it has.
    if (!replied) {
      cur.items.push({ kind: 'reply', model })
      replied = true
    }
  }
  return out
}

/** What an input line means: a prompt (with plan flag), a mode switch, or nothing. */
export function classify(raw: string): { text?: string; plan: boolean } {
  const t = raw.trim()
  if (t === '' || t.startsWith('!')) return { plan: false }
  if (!t.startsWith('/')) return { text: raw, plan: false }
  const m = /^\/(\S+)\s*([\s\S]*)$/.exec(t)
  const cmd = m?.[1]?.toLowerCase() ?? ''
  const rest = m?.[2] ?? ''
  if (cmd === 'ask' || cmd === 'architect' || cmd === 'code') {
    const plan = cmd !== 'code'
    return rest.trim() === '' ? { plan } : { text: rest, plan }
  }
  if (cmd === 'chat-mode') return { plan: /^(ask|architect)\b/.test(rest.trim()) }
  return { plan: false }
}

function buildSessions(id: string, chats: ChatSession[], inputs: InputEntry[]): AgentSession[] {
  const out: AgentSession[] = []
  const session = (key: string): AgentSession => ({
    agent: AGENT.aider,
    id: `${id}#${key}`,
    human: true,
    plan: false,
    events: [],
  })
  const human = (s: AgentSession, raw: string, at: number, offset: number) => {
    const c = classify(raw)
    if (c.plan) s.plan = true
    if (c.text !== undefined) s.events.push({ kind: 'human', at, offset, text: c.text })
  }

  if (!chats.length) {
    let cur: AgentSession | undefined
    let prev = -Infinity
    for (const e of inputs) {
      if (!cur || e.at - prev > GAP_SECONDS) {
        cur = session(String(e.at))
        out.push(cur)
      }
      prev = e.at
      human(cur, e.text, e.at, e.offset)
    }
    return out
  }

  // Input entries per chat session: the session that started last at or before the entry.
  const per: InputEntry[][] = chats.map(() => [])
  for (const e of inputs) {
    let i = 0
    while (i + 1 < chats.length && chats[i + 1]!.start[0] <= e.at) i++
    per[i]!.push(e)
  }
  chats.forEach((c, i) => {
    const s = session(c.label)
    s.plan = c.plan
    const entries = per[i]!
    let k = 0
    let [at, offset] = c.start
    for (const item of c.items) {
      if (item.kind === 'prompt') {
        const e = entries[k++]
        if (e) [at, offset] = [e.at, e.offset]
        human(s, e ? e.text : item.text, at, offset)
      } else if (item.kind === 'reply') {
        s.events.push({ kind: 'reply', at, offset, model: item.model } satisfies AgentEvent)
      } else s.events.push({ kind: 'interrupt', at, offset })
    }
    for (; k < entries.length; k++) human(s, entries[k]!.text, entries[k]!.at, entries[k]!.offset)
    out.push(s)
  })
  return out
}

/** The enclosing git root of a directory (the directory itself included), if any. */
async function gitRoot(dir: string, stop: string): Promise<string | undefined> {
  let d = dir
  for (let i = 0; i < 40; i++) {
    if (await exists(join(d, '.git'))) return d
    const up = dirname(d)
    if (up === d || d === stop) return undefined
    d = up
  }
  return undefined
}

async function real(p: string): Promise<string> {
  try {
    return await realpath(p)
  } catch {
    return p
  }
}

async function candidates(ctx: CollectContext): Promise<string[]> {
  const dirs: string[] = []
  for (const cwd of [...ctx.agentCwds]) {
    dirs.push(cwd)
    const root = await gitRoot(cwd, ctx.home)
    if (root) dirs.push(root)
  }
  dirs.push(...ctx.roots, ctx.home)
  return dirs
}

export const aider: AgentAdapter = {
  agent: AGENT.aider,
  async read(ctx): Promise<AgentSourceData> {
    const sessions: AgentSession[] = []
    const files = new Seen()
    const envChat = ctx.env.AIDER_CHAT_HISTORY_FILE
    const envInput = ctx.env.AIDER_INPUT_HISTORY_FILE
    const names: [string | undefined, string | undefined][] = [[CHAT_FILE, INPUT_FILE]]
    if ((envChat && !isAbsolute(envChat)) || (envInput && !isAbsolute(envInput))) {
      names.push([
        envChat && !isAbsolute(envChat) ? envChat : CHAT_FILE,
        envInput && !isAbsolute(envInput) ? envInput : INPUT_FILE,
      ])
    }
    const pairs: { dir?: string; chat?: string; input?: string }[] = []
    if ((envChat && isAbsolute(envChat)) || (envInput && isAbsolute(envInput))) {
      pairs.push({
        chat: envChat && isAbsolute(envChat) ? envChat : undefined,
        input: envInput && isAbsolute(envInput) ? envInput : undefined,
      })
    }
    try {
      for (const dir of await candidates(ctx)) {
        for (const [c, i] of names) {
          pairs.push({ dir, chat: c && join(dir, c), input: i && join(dir, i) })
        }
      }
      for (const p of pairs) {
        try {
          const chat = p.chat && (await exists(p.chat)) ? await real(p.chat) : undefined
          const input = p.input && (await exists(p.input)) ? await real(p.input) : undefined
          if (!chat && !input) continue
          // A pair counts once; a file already read in another pair is not read again.
          const useChat = chat && files.first(chat) ? chat : undefined
          const useInput = input && files.first(input) ? input : undefined
          if (!useChat && !useInput) continue
          const chats = useChat ? await readChat(useChat) : []
          const inputs = useInput ? await readInput(useInput) : []
          const id = useChat ?? useInput!
          const found = buildSessions(id, chats, inputs)
          if (found.some((s) => s.events.length) && p.dir) ctx.agentCwds.add(p.dir)
          sessions.push(...found)
        } catch {
          ctx.warn('other', 'Aider history could not be read')
        }
      }
    } catch {
      ctx.warn('other', 'Aider history could not be read')
    }
    return { sessions, history: [] }
  },
}
