// Normalized agent transcript model. Each agent adapter turns its own log format into
// AgentSession objects; aggregate.ts computes the payload from these alone, so adding an agent
// means writing one adapter (see README.md in this folder).

import type { CollectContext } from '../modules/types'

export type AgentEvent =
  /** A message the human typed. `text` stays in memory; only counts leave the collector. */
  | { kind: 'human'; at: number; offset: number; text: string }
  /** One assistant reply (an API message), with the raw model id. */
  | { kind: 'reply'; at: number; offset: number; model: string }
  /** One tool call, by tool name only (never its input or result). */
  | { kind: 'tool'; at: number; offset: number; name: string }
  /** The human interrupted a turn. */
  | { kind: 'interrupt'; at: number; offset: number }

export interface AgentSession {
  /** agents.json id. */
  agent: number
  /** Unique within the agent (dedup key). */
  id: string
  /** False for subagent / review threads: their tool calls count, nothing else does. */
  human: boolean
  /** The session used plan mode at least once. */
  plan: boolean
  /** Events in file order. */
  events: AgentEvent[]
}

export interface AgentSourceData {
  sessions: AgentSession[]
  /**
   * Extra human messages outside the transcripts (Claude Code history.jsonl), each
   * `[epoch, offset, text?]`. The text only ever leaves as the masked first message of the year.
   */
  history: [number, number, string?][]
}

export interface AgentAdapter {
  /** agents.json id. */
  agent: number
  /** Reads this agent's logs. Must never throw; report failures through ctx.warn. */
  read(ctx: CollectContext): Promise<AgentSourceData>
}
