import { basename } from 'node:path'

import { AgentKey, type AgentModule } from '@unwrapped/codec/node'

import { agentName, agentSource, modelName, SOURCE } from '../dicts'
import {
  RangeTracker,
  type CollectContext,
  type ModuleAdapter,
  type ModuleResult,
} from '../modules/types'
import { dayString, localTime } from '../time'
import { quoteMessage, repoMatcher } from '../semantic/mask'
import { aggregateAgents, type AgentInput } from './aggregate'
import { aider } from './aider'
import { amp } from './amp'
import { antigravity } from './antigravity'
import { augment } from './augment'
import { claudeCode } from './claude'
import { cline } from './cline'
import { codex } from './codex'
import { continueDev } from './continue'
import { copilotCli } from './copilot-cli'
import { crush } from './crush'
import { cursorIde } from './cursor'
import { cursorCli } from './cursor-cli'
import { factoryDroid } from './droid'
import { geminiCli } from './gemini'
import { goose } from './goose'
import { grok } from './grok'
import { kimiCode } from './kimi'
import { amazonQ, kiroCli as kiro } from './kiro'
import { kiloExt } from './kilo-ext'
import { kiloCli, opencode } from './opencode'
import { openhands } from './openhands'
import { pi } from './pi'
import { qwenCode } from './qwen'
import { rooCode } from './roo'
import { mistralVibe } from './vibe'
import { vscodeCopilot } from './vscode-copilot'
import { warp } from './warp'
import { zed } from './zed'
import type { AgentAdapter } from './types'

/**
 * Registered agent adapters, read in this order. Add new agents here (see README.md). Several
 * adapters may share an agent id (a vendor's CLI and its IDE extension). Aider stays last: it has
 * no global index and looks in the working directories the others found (ctx.agentCwds).
 */
export const AGENT_ADAPTERS: AgentAdapter[] = [
  claudeCode,
  codex,
  geminiCli,
  qwenCode,
  copilotCli,
  vscodeCopilot,
  cursorIde,
  cursorCli,
  grok,
  kimiCode,
  mistralVibe,
  opencode,
  kiloCli,
  kiloExt,
  crush,
  goose,
  pi,
  factoryDroid,
  amp,
  openhands,
  augment,
  amazonQ,
  kiro,
  warp,
  continueDev,
  cline,
  rooCode,
  zed,
  antigravity,
  aider,
]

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
    // git runs after this module, so repo names come from the transcripts' working directories.
    const repos = repoMatcher([...ctx.agentCwds].map((d) => basename(d)).filter(Boolean))
    const agg = aggregateAgents(inputs, ctx.year, (t) => quoteMessage(t, repos))
    const range = new RangeTracker()
    for (const [agent, days] of agg.transcriptDays) {
      const src = agentSource(agent)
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
  for (const a of AGENT_ADAPTERS) if (agentSource(a.agent) === src) return agentName(a.agent)
  return 'other agent'
}
