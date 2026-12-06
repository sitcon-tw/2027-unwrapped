// Continue (VS Code / JetBrains extension, and the `cn` CLI, which shares the directory) adapter.
//
// Reads ${CONTINUE_GLOBAL_DIR:-~/.continue}/sessions/<sessionId>.json and the index
// sessions/sessions.json ([{sessionId, dateCreated, workspaceDirectory}]). A session file is
// {sessionId, workspaceDirectory, history: [{message{role, content, toolCalls[]},
// promptLogs[{modelTitle}], toolCallStates[{status}]}], mode, chatModelTitle}.
//
// Human: role "user" messages (tool results are role "tool"); a bare slash command is dropped.
// Replies: one per role "assistant" message, model = promptLogs[0].modelTitle, else the
// session's chatModelTitle (Continue logs the configured model title, not always an API id).
// Tools: assistant message.toolCalls[].function.name. Interrupt: a toolCallStates entry with
// status "canceled". Plan: session mode "plan".
//
// Continue stores no per-message timestamps: every event of a session gets the session's
// dateCreated (index first, then the session file; ms string in the IDE, ISO in the CLI), and
// only when neither exists the file's mtime.
//
// Never read: titles, contextItems, prompt logs' prompt/completion, tool arguments and outputs,
// tool-result messages' content, reasoning, summaries. The reviver drops those keys.

import { stat } from 'node:fs/promises'
import { join } from 'node:path'

import { AGENT } from '../dicts'
import type { CollectContext } from '../modules/types'
import type { AgentAdapter, AgentEvent, AgentSession, AgentSourceData } from './types'
import { arr, list, readJson, rec, type Rec, Seen, str, when } from './util'
import { uriPath } from './vscode-copilot'

const DROP = new Set([
  'title',
  'contextItems',
  'prompt',
  'completion',
  'arguments',
  'output',
  'reasoning',
  'conversationSummary',
  'toolCall',
  'editorState',
  'usage',
])

function reviver(this: unknown, key: string, value: unknown): unknown {
  if (DROP.has(key)) return undefined
  const holder = this as Rec
  if (key === 'content' && holder && typeof holder === 'object' && holder.role !== 'user')
    return undefined
  return value
}

const SLASH = /^\/[a-z][\w:-]*\s*$/i

function typed(content: unknown): string | undefined {
  if (typeof content === 'string') return content
  const parts = arr(content).flatMap((p) => {
    const r = rec(p)
    return r?.type === 'text' && typeof r.text === 'string' ? [r.text] : []
  })
  return parts.length ? parts.join('\n') : undefined
}

/** Epoch time of a dateCreated value ("1795500000000" ms string, number or ISO). */
function created(v: unknown): [number, number] | undefined {
  if (typeof v === 'string' && /^\d{10,}$/.test(v)) return when(Number(v))
  return when(v)
}

export function continueRoot(ctx: CollectContext): string {
  return ctx.env.CONTINUE_GLOBAL_DIR ?? join(ctx.home, '.continue')
}

export const continueDev: AgentAdapter = {
  agent: AGENT.continue,
  async read(ctx): Promise<AgentSourceData> {
    const sessions: AgentSession[] = []
    const dir = join(continueRoot(ctx), 'sessions')
    const files = (await list(dir)).filter(
      (e) => e.file && e.name.endsWith('.json') && e.name !== 'sessions.json',
    )
    if (!files.length) return { sessions, history: [] }
    const index = new Map<string, Rec>()
    for (const m of arr(await readJson(join(dir, 'sessions.json'), reviver))) {
      const id = str(rec(m)?.sessionId)
      if (id) index.set(id, rec(m)!)
    }
    const seen = new Seen()
    for (const f of files) {
      try {
        const s = rec(await readJson(f.path, reviver))
        if (!s) continue
        const id = str(s.sessionId) ?? f.name.slice(0, -5)
        if (!seen.first(id)) continue
        const meta = index.get(id)
        let t = created(meta?.dateCreated) ?? created(s.dateCreated)
        if (!t) t = when((await stat(f.path)).mtimeMs)
        if (!t) continue
        const [at, offset] = t
        const session: AgentSession = {
          agent: AGENT.continue,
          id,
          human: true,
          plan: s.mode === 'plan',
          events: [],
        }
        const ev = (e: AgentEvent) => session.events.push(e)
        const sessionModel = str(s.chatModelTitle) ?? ''
        for (const item of arr(s.history)) {
          const h = rec(item)
          const msg = rec(h?.message)
          if (!h || !msg) continue
          if (msg.role === 'user') {
            const text = typed(msg.content)
            if (text && text.trim() && !SLASH.test(text.trim()))
              ev({ kind: 'human', at, offset, text })
          } else if (msg.role === 'assistant') {
            const model = str(rec(arr(h.promptLogs)[0])?.modelTitle) ?? sessionModel
            ev({ kind: 'reply', at, offset, model })
            for (const c of arr(msg.toolCalls)) {
              const name = str(rec(rec(c)?.function)?.name)
              if (name) ev({ kind: 'tool', at, offset, name })
            }
            if (arr(h.toolCallStates).some((x) => rec(x)?.status === 'canceled'))
              ev({ kind: 'interrupt', at, offset })
          }
        }
        if (!session.events.length) continue
        const cwd = uriPath(meta?.workspaceDirectory) ?? uriPath(s.workspaceDirectory)
        if (cwd) ctx.agentCwds.add(cwd)
        sessions.push(session)
      } catch {
        ctx.warn('other', 'Continue sessions could not be read')
      }
    }
    return { sessions, history: [] }
  },
}
