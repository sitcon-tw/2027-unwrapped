// F3 agent picker: which tool the person pastes the prompt into. It changes the steps shown
// around the prompt, never the prompt itself; only the terminal path runs a single npx line.
// The choice is not sensitive, so it is kept for the browser session (sessionStorage).

import { useSyncExternalStore } from 'react'

import { createStore } from '@/data/store'

import type { PromptInput } from './prompt'

export const AGENTS = [
  'claude-code',
  'codex',
  'gemini',
  'cursor',
  'copilot',
  'other',
  'terminal',
] as const
export type AgentId = (typeof AGENTS)[number]

/** sessionStorage key for the last pick. */
export const AGENT_STORAGE_KEY = 'unwrapped:agent'

export function isAgentId(value: unknown): value is AgentId {
  return typeof value === 'string' && (AGENTS as readonly string[]).includes(value)
}

function session(): Storage | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage
  } catch {
    return null // storage blocked (privacy mode, sandboxed frame)
  }
}

function readStored(): AgentId | null {
  try {
    const value = session()?.getItem(AGENT_STORAGE_KEY)
    return isAgentId(value) ? value : null
  } catch {
    return null
  }
}

interface AgentState {
  agent: AgentId | null
}

export const agentStore = createStore<AgentState>({ agent: readStored() })

export function useAgent(): AgentId | null {
  return useSyncExternalStore(
    agentStore.subscribe,
    () => agentStore.getState().agent,
    () => agentStore.getState().agent,
  )
}

export function setAgent(agent: AgentId): void {
  agentStore.setState({ agent })
  try {
    session()?.setItem(AGENT_STORAGE_KEY, agent)
  } catch {
    // Not remembered; the pick still holds for this page.
  }
}

/**
 * Entering the flow. Home's 「我沒有 agent」 preselects the terminal; the normal entry keeps
 * whatever was picked earlier in the session (nothing, the first time).
 */
export function enterFlow(noAgent: boolean): void {
  if (noAgent) setAgent('terminal')
}

/**
 * What the prompt block is built from for this pick. The terminal runs one npx line without an
 * agent to label anything, so semantic analysis drops out; every agent gets the same prompt.
 */
export function promptInputFor(
  agent: AgentId | null,
  input: Omit<PromptInput, 'noAgent'>,
): PromptInput {
  if (agent === 'terminal') {
    return { ...input, noAgent: true, modules: { ...input.modules, semantic: false } }
  }
  return { ...input, noAgent: false }
}

/** True when the pick quietly drops semantic analysis the person switched on. */
export function dropsSemantic(agent: AgentId | null, semanticOn: boolean): boolean {
  return agent === 'terminal' && semanticOn
}

/** Test hook. */
export function resetAgentForTests(agent: AgentId | null = null): void {
  agentStore.setState({ agent })
}
