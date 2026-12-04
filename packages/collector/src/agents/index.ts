import { AgentKey, type AgentModule } from '@unwrapped/codec/node'

import { AGENT, agentName, modelName, SOURCE } from '../dicts'
import {
  RangeTracker,
  type CollectContext,
  type ModuleAdapter,
  type ModuleResult,
} from '../modules/types'
import { dayString, localTime } from '../time'
import { aggregateAgents, type AgentInput } from './aggregate'
import { claudeCode } from './claude'
import { codex } from './codex'
import type { AgentAdapter } from './types'

/** Registered agent adapters. Add new agents here (see README.md). */
export const AGENT_ADAPTERS: AgentAdapter[] = [claudeCode, codex]

/** meta 6 source code for an agent's transcripts. */
const TRANSCRIPT_SOURCE: Record<number, number> = {
  [AGENT.claudeCode]: SOURCE.claudeTranscripts,
  [AGENT.codex]: SOURCE.codex,
}

export const agentModule: ModuleAdapter<AgentModule> = {
  name: 'agent',
  async collect(ctx: CollectContext): Promise<ModuleResult<AgentModule>> {
    const inputs: AgentInput[] = []
    for (const a of AGENT_ADAPTERS) {
      try {
        const data = await a.read(ctx)
        inputs.push({ agent: a.agent, data })
        for (const s of data.sessions) {
          if (!s.human) continue
          ctx.shared.sessions.push(s)
          for (const e of s.events) {
            if (e.kind === 'human' && localTime(e.at, e.offset).year === ctx.year) {
              ctx.shared.humanMessages.push({
                agent: a.agent,
                session: s.id,
                at: e.at,
                offset: e.offset,
                text: e.text,
              })
            }
          }
        }
      } catch {
        ctx.warn('other', `${agentName(a.agent)} logs could not be read`)
      }
    }
    const agg = aggregateAgents(inputs, ctx.year)
    const range = new RangeTracker()
    for (const [agent, days] of agg.transcriptDays) {
      const src = TRANSCRIPT_SOURCE[agent] ?? 8
      for (const d of days) range.add(src, d)
    }
    for (const d of agg.historyDays) range.add(SOURCE.claudeHistory, d)

    const m = agg.module
    const preview = m
      ? [
          {
            label: 'agents',
            value: m[AgentKey.usage]
              .map(([id, s, msg]) => `${agentName(id)} ${s} sessions / ${msg} messages`)
              .join(', '),
          },
          { label: 'messages (year)', value: String(m[AgentKey.messages]) },
          { label: 'questions', value: String(m[AgentKey.questions]) },
          { label: 'replies', value: String(m[AgentKey.replies]) },
          { label: 'interrupts', value: String(m[AgentKey.interrupts]) },
          { label: 'plan-mode sessions', value: String(m[AgentKey.planSessions]) },
          {
            label: 'models',
            value: m[AgentKey.models]
              .slice(0, 3)
              .map(([id, n]) => `${modelName(id)} ${n}`)
              .join(', '),
          },
          ...range.list().map(([src, f, l]) => ({
            label: `range ${srcLabel(src)}`,
            value: `${dayString(f)} .. ${dayString(l)}`,
          })),
        ]
      : [{ label: 'messages', value: '0' }]
    return { data: m, dataRange: range.list(), preview }
  },
}

function srcLabel(src: number): string {
  if (src === SOURCE.claudeTranscripts) return 'Claude Code transcripts'
  if (src === SOURCE.claudeHistory) return 'Claude Code history'
  if (src === SOURCE.codex) return 'Codex'
  return 'other agent'
}
