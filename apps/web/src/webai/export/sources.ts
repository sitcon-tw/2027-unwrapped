import agentsDict from '@unwrapped/codec/dict/agents.json' with { type: 'json' }

import type { ExportSource } from './types'

/** agents.json id and codes.json `source` of a web chat, looked up by the agents.json key. */
function lookup(key: string): { agent: number; source: number } {
  const e = (agentsDict.entries as readonly { id: number; key: string; source?: number }[]).find(
    (x) => x.key === key,
  )
  if (!e || e.source === undefined) throw new Error(`agents.json: no ${key} with a source`)
  return { agent: e.id, source: e.source }
}

export const EXPORT_AGENTS: Readonly<Record<ExportSource, { agent: number; source: number }>> = {
  chatgpt: lookup('chatgpt'),
  'claude-ai': lookup('claude-ai'),
}
