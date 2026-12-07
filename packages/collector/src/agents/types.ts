// Normalized agent transcript model. Each agent adapter turns its own log format into
// AgentSession objects; aggregate.ts computes the payload from these alone, so adding an agent
// means writing one adapter (see README.md in this folder). The session types live in
// @unwrapped/codec (agent-features.ts), shared with the web app's chat-export reader.

import type { AgentSourceData } from '@unwrapped/codec/node'

import type { CollectContext } from '../modules/types'

export type { AgentEvent, AgentSession, AgentSourceData } from '@unwrapped/codec/node'

export interface AgentAdapter {
  /** agents.json id. */
  agent: number
  /** Reads this agent's logs. Must never throw; report failures through ctx.warn. */
  read(ctx: CollectContext): Promise<AgentSourceData>
}
