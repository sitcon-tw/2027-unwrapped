// Entry-flow choices for this page lifetime. Memory only: emails, nickname and the nonce never
// touch Web Storage (PLAN-impl §2.5). The nickname and the nonce are mirrored into the app
// store's payload slice, where the ViewModel reads them.

import { useSyncExternalStore } from 'react'

import { createStore, updateSlice } from '@/data/store'

import { initialSelection, type ModuleId, type ModuleSelection } from './modules'
import { newNonce } from './prompt'

export interface FlowState {
  /** Entered through 「我沒有 agent」: the prompt becomes one npx line, semantic is unavailable. */
  noAgent: boolean
  modules: ModuleSelection
  /** Addresses typed by hand (GitHub's come from the snapshot). Always ≥ 1 input row. */
  emails: string[]
  /** Prompt nonce issued in this page lifetime; null until the prompt page is reached. */
  nonce: number | null
  /** The prompt was copied at least once (F3: the done button turns primary). */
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

export function setModule(id: ModuleId, on: boolean): void {
  const s = flowStore.getState()
  if (id === 'semantic' && s.noAgent) return
  flowStore.setState({ modules: { ...s.modules, [id]: on }, copied: false })
}

/** Restore switches carried through the GitHub round trip (see `selectionParam`). */
export function restoreModules(modules: ModuleSelection): void {
  const s = flowStore.getState()
  flowStore.setState({ modules: s.noAgent ? { ...modules, semantic: false } : modules })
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

/** Compact form of the switches for a URL: e.g. `github,git,agent`. */
export function selectionParam(modules: ModuleSelection): string {
  return (Object.keys(modules) as ModuleId[]).filter((k) => modules[k]).join(',')
}

export function parseSelectionParam(value: unknown, base: ModuleSelection): ModuleSelection | null {
  if (typeof value !== 'string') return null
  const on = new Set(value.split(','))
  const out = { ...base }
  for (const k of Object.keys(out) as ModuleId[]) out[k] = on.has(k)
  return out
}

/** Test hook. */
export function resetFlowForTests(): void {
  flowStore.setState(fresh())
}
