// Entry-flow choices for this page lifetime. Memory only: emails, nickname and the nonce never
// touch Web Storage (PLAN-impl §2.5). The GitHub login lives in identity.ts. The nickname and the nonce are mirrored into the app
// store's payload slice, where the ViewModel reads them.

import { useSyncExternalStore } from 'react'

import { createStore, updateSlice } from '@/data/store'

import { initialSelection, type ModuleId, type ModuleSelection } from './modules'
import { newNonce } from './prompt'

export interface FlowState {
  /** Entered through 「我沒有 agent」: semantic starts off (the terminal is preselected on F3). */
  noAgent: boolean
  /** F3's options. `github` is unused here: GitHub is decided on F2. */
  modules: ModuleSelection
  /** Extra commit addresses typed in F3's options. Always ≥ 1 input row. */
  emails: string[]
  /** Prompt nonce issued in this page lifetime; null until the prompt page is reached. */
  nonce: number | null
  /** The prompt was copied at least once. */
  copied: boolean
}

function fresh(noAgent = false): FlowState {
  return { noAgent, modules: initialSelection(noAgent), emails: [''], nonce: null, copied: false }
}

export const flowStore = createStore<FlowState>(fresh())

export function useFlow<T>(selector: (s: FlowState) => T): T {
  return useSyncExternalStore(
    flowStore.subscribe,
    () => selector(flowStore.getState()),
    () => selector(flowStore.getState()),
  )
}

/** Switch between the normal and the no-agent entry. Resets choices only when it changes. */
export function setNoAgent(noAgent: boolean): void {
  if (flowStore.getState().noAgent === noAgent) return
  flowStore.setState({ ...fresh(noAgent), emails: flowStore.getState().emails })
}

/** Semantic analysis is only unavailable on the terminal path, which drops it (agents.ts). */
export function setModule(id: ModuleId, on: boolean): void {
  const s = flowStore.getState()
  // The leak scan has no switch of its own: it reads the agent logs, so it follows that switch.
  const extra = id === 'agent' ? { leaks: on } : {}
  flowStore.setState({ modules: { ...s.modules, [id]: on, ...extra }, copied: false })
}

export function setEmail(index: number, value: string): void {
  const emails = [...flowStore.getState().emails]
  emails[index] = value
  flowStore.setState({ emails, copied: false })
}

export function addEmail(): void {
  flowStore.setState((s) => ({ emails: [...s.emails, ''] }))
}

export function setNickname(nickname: string): void {
  updateSlice('payload', { nickname: nickname.slice(0, 24) })
}

/** The nonce for this page lifetime, issued on first use and published for the warning check. */
export function ensureNonce(): number {
  const s = flowStore.getState()
  if (s.nonce !== null) return s.nonce
  const nonce = newNonce()
  flowStore.setState({ nonce })
  updateSlice('payload', { expectedNonce: nonce })
  return nonce
}

export function markCopied(): void {
  flowStore.setState({ copied: true })
}

/** Test hook. */
export function resetFlowForTests(): void {
  flowStore.setState(fresh())
}
