import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  AGENT_STORAGE_KEY,
  agentStore,
  AGENTS,
  dropsSemantic,
  enterFlow,
  isAgentId,
  promptInputFor,
  resetAgentForTests,
  setAgent,
} from './agents'
import { ALL_ON } from './modules'
import { buildPrompt } from './prompt'

const base = { modules: ALL_ON, emails: ['you@example.com'], nonce: 42130613 }

describe('agent picker state', () => {
  beforeEach(() => {
    sessionStorage.clear()
    resetAgentForTests()
  })
  afterEach(() => sessionStorage.clear())

  it('starts with nothing picked', () => {
    expect(agentStore.getState().agent).toBeNull()
  })

  it('remembers the pick for the session', () => {
    setAgent('codex')
    expect(agentStore.getState().agent).toBe('codex')
    expect(sessionStorage.getItem(AGENT_STORAGE_KEY)).toBe('codex')
  })

  it('preselects the terminal when entering through 「我沒有 agent」', () => {
    setAgent('cursor')
    enterFlow(true)
    expect(agentStore.getState().agent).toBe('terminal')
  })

  it('keeps the earlier pick on the normal entry', () => {
    setAgent('gemini')
    enterFlow(false)
    expect(agentStore.getState().agent).toBe('gemini')
  })

  it('accepts only known ids', () => {
    for (const a of AGENTS) expect(isAgentId(a)).toBe(true)
    expect(isAgentId('chatgpt')).toBe(false)
    expect(isAgentId(null)).toBe(false)
  })
})

describe('prompt for each pick', () => {
  it('gives every agent (and no pick yet) the very same prompt', () => {
    const reference = buildPrompt({ ...base, noAgent: false })
    for (const agent of [null, ...AGENTS.filter((a) => a !== 'terminal')] as const) {
      expect(buildPrompt(promptInputFor(agent, base)), String(agent)).toBe(reference)
    }
  })

  it('gives the terminal one npx line without semantic analysis', () => {
    const input = promptInputFor('terminal', base)
    expect(input.noAgent).toBe(true)
    expect(input.modules.semantic).toBe(false)
    expect(buildPrompt(input)).not.toContain('\n')
    expect(buildPrompt(input)).toContain('--modules git,agent,shell,leaks ')
  })

  it('flags the terminal dropping semantic only when it was on', () => {
    expect(dropsSemantic('terminal', true)).toBe(true)
    expect(dropsSemantic('terminal', false)).toBe(false)
    expect(dropsSemantic('codex', true)).toBe(false)
  })
})
