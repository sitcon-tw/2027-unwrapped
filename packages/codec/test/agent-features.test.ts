import { describe, expect, it } from 'vitest'

import {
  AgentAccumulator,
  aggregateAgents,
  type AgentInput,
  type AgentSession,
} from '../src/agent-features'
import { DICT_VERSIONS, modelId, toolId } from '../src/dicts'
import { AgentKey, MetaKey, type Payload } from '../src/schema'
import { validatePayloadV1 } from '../src/validate'

// 2026-03-02 (a Monday) 09:00 UTC, Taipei offset.
const T = Date.UTC(2026, 2, 2, 9) / 1000
const TPE = 480

function session(agent: number, id: string, start: number, texts: string[]): AgentSession {
  return {
    agent,
    id,
    human: true,
    plan: false,
    events: texts.flatMap((text, i) => [
      { kind: 'human' as const, at: start + i * 120, offset: TPE, text },
      { kind: 'reply' as const, at: start + i * 120 + 30, offset: TPE, model: 'some-model' },
      { kind: 'tool' as const, at: start + i * 120 + 40, offset: TPE, name: 'Bash' },
    ]),
  }
}

const inputs: AgentInput[] = [
  {
    agent: 1,
    data: {
      sessions: [
        session(1, 'a', T, ['why does this fail?', 'fix it', 'thanks!']),
        session(1, 'b', T + 86400, ['1. add a test\n2. run it', 'no, use vitest']),
      ],
      history: [[T + 3 * 86400, TPE, 'hello']],
    },
  },
  { agent: 2, data: { sessions: [session(2, 'c', T + 7200, ['what is this?'])], history: [] } },
]

describe('AgentAccumulator', () => {
  it('fed one session at a time matches aggregateAgents', () => {
    const acc = new AgentAccumulator(2026)
    for (const { agent, data } of inputs) {
      const sink = acc.begin(agent)
      for (const s of data.sessions) sink.session(s)
      sink.history(data.history)
      sink.end()
    }
    expect(acc.finish()).toEqual(aggregateAgents(inputs, 2026))
  })

  it('counts a reply without a model in replies but in no model family', () => {
    const s = session(1, 'x', T, ['hi', 'more'])
    for (const e of s.events) if (e.kind === 'reply') delete e.model
    const m = aggregateAgents([{ agent: 1, data: { sessions: [s], history: [] } }], 2026).module!
    expect(m[AgentKey.replies]).toBe(2)
    expect(m[AgentKey.models]).toEqual([])
  })

  it('keeps no text without a quoter and quotes the first message with one', () => {
    expect(aggregateAgents(inputs, 2026).module![AgentKey.firstText]).toBeUndefined()
    const quoted = aggregateAgents(inputs, 2026, (t) => t.toUpperCase()).module!
    expect(quoted[AgentKey.firstText]).toBe('WHY DOES THIS FAIL?')
  })

  it('builds a module the schema accepts', () => {
    const { module } = aggregateAgents(inputs, 2026)
    expect(module).not.toBeNull()
    expect(module![AgentKey.usage]).toEqual([
      [1, 2, 6, 5],
      [2, 1, 1, 1],
    ])
    expect(module![AgentKey.models]).toEqual([[modelId('some-model'), 6]])
    expect(module![AgentKey.tools]).toEqual([[toolId('Bash'), 6]])
    const payload: Payload = {
      0: {
        [MetaKey.collector]: 'test',
        [MetaKey.agent]: 0,
        [MetaKey.nonce]: 0,
        [MetaKey.generatedAt]: T,
        [MetaKey.tzOffset]: TPE,
        [MetaKey.modules]: [2],
        [MetaKey.ranges]: [],
        [MetaKey.dicts]: DICT_VERSIONS,
        [MetaKey.year]: 2026,
        [MetaKey.collectSeconds]: 1,
      },
      2: module!,
    }
    expect(validatePayloadV1(payload)).toEqual([])
  })

  it('ignores events outside the year', () => {
    const old = session(1, 'old', Date.UTC(2025, 5, 1) / 1000, ['hi'])
    const agg = aggregateAgents([{ agent: 1, data: { sessions: [old], history: [] } }], 2026)
    expect(agg.module).toBeNull()
  })
})
