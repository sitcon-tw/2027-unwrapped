import { AgentAxesKey, AgentKey, MetaKey, type AgentModule, type Payload } from '@unwrapped/codec'
import { describe, expect, it } from 'vitest'

import { clone, load } from './__tests__/load'
import { buildViewModel } from './build'
import { mergeAgentModules, mergeWebExport } from './merge'

const full = load('full').payload!
const agent = full[2]!

/** A web export as the browser builds it: meta plus an agent module only. */
function webExport(module: AgentModule): Payload {
  return {
    0: {
      ...full[0],
      [MetaKey.collector]: 'web-export',
      [MetaKey.agent]: 0,
      [MetaKey.modules]: [2],
      [MetaKey.ranges]: [[8, 20454, 20818]],
    },
    2: module,
  } as Payload
}

describe('mergeAgentModules', () => {
  const twice = mergeAgentModules(agent, agent)

  it('adds counts and histograms', () => {
    expect(twice[AgentKey.sessions]).toBe(agent[AgentKey.sessions] * 2)
    expect(twice[AgentKey.replies]).toBe(agent[AgentKey.replies] * 2)
    expect(twice[AgentKey.hourWeek][10]).toBe((agent[AgentKey.hourWeek][10] ?? 0) * 2)
  })

  it('keeps averages and shares when both sides agree', () => {
    expect(twice[AgentKey.axes]).toEqual(agent[AgentKey.axes])
  })

  it('weights averages by what they were averaged over', () => {
    const b = clone(agent) as AgentModule & Record<number, unknown>
    const axes = { ...agent[AgentKey.axes], [AgentAxesKey.charsPerMessage]: 0 }
    ;(b as Record<number, unknown>)[AgentKey.axes] = axes
    ;(b as Record<number, unknown>)[AgentKey.transcriptMessages] = agent[AgentKey.transcriptMessages] * 3
    const m = mergeAgentModules(agent, b)
    expect(m[AgentKey.axes][AgentAxesKey.charsPerMessage]).toBe(
      Math.round(agent[AgentKey.axes][AgentAxesKey.charsPerMessage] / 4),
    )
  })

  it('takes the earlier first message, and drops a 42nd message it cannot be sure of', () => {
    expect(twice[AgentKey.firstRequest]).toEqual(agent[AgentKey.firstRequest])
    expect(twice[AgentKey.message42]).toBeNull()
  })

  it('keeps the 42nd message when the other side starts after it', () => {
    const m42 = agent[AgentKey.message42]
    if (!m42) return
    const later = clone(agent) as AgentModule
    ;(later as Record<number, unknown>)[AgentKey.firstRequest] = [m42[0] + 86400, m42[1]]
    expect(mergeAgentModules(agent, later)[AgentKey.message42]).toEqual(m42)
  })
})

describe('mergeWebExport', () => {
  it('passes either side through alone', () => {
    const web = webExport(agent)
    expect(mergeWebExport(full, null)).toBe(full)
    expect(mergeWebExport(null, web)).toBe(web)
  })

  it("keeps the collector's meta and adds the export's range", () => {
    const merged = mergeWebExport(full, webExport(agent))!
    expect(merged[0][MetaKey.nonce]).toBe(full[0][MetaKey.nonce])
    expect(merged[0][MetaKey.ranges]).toHaveLength(full[0][MetaKey.ranges].length + 1)
    expect(merged[1]).toBe(full[1])
    expect(merged[2]![AgentKey.sessions]).toBe(agent[AgentKey.sessions] * 2)
  })

  it('adds the agent module to a payload without one', () => {
    const noAgent = load('no-agent').payload!
    const merged = mergeWebExport(noAgent, webExport(agent))!
    expect(merged[0][MetaKey.modules]).toContain(2)
    const vm = buildViewModel(merged, null, { webExport: true })
    expect(vm.meta.has.agent).toBe(true)
    expect(vm.meta.has.webExport).toBe(true)
    expect(vm['agent-lineup'].ok).toBe(true)
  })
})
