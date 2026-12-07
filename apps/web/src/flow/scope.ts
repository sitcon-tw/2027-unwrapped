// F2 範圍: which parts of the year the person wants to open (GitHub, the coding agents on their
// computer, web AI chats), and for the web AI, how (an export of the chats, or the AI's own
// memory). The steps of /start follow from these choices (sequence.ts). Choices only, no data:
// kept in sessionStorage so they survive the GitHub sign-in's full-page redirect.

import { useSyncExternalStore } from 'react'

import { readJson, STORAGE_KEYS, writeJson } from '@/data/storage'
import { createStore } from '@/data/store'

export const SCOPES = ['github', 'local', 'web'] as const
export type ScopeId = (typeof SCOPES)[number]
export type Scopes = Record<ScopeId, boolean>

export type WebMethod = 'memory' | 'export'

/** The web AIs the memory prompt has a hint for; `other` asks the AI to name itself. */
export const WEB_AIS = ['chatgpt', 'claude', 'gemini', 'other'] as const
export type WebAiId = (typeof WEB_AIS)[number]

export interface ScopeState {
  scopes: Scopes
  webMethod: WebMethod | null
  webAi: WebAiId | null
}

const NONE: Scopes = { github: false, local: false, web: false }

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function readStored(): ScopeState {
  const v = readJson('session', STORAGE_KEYS.scopes)
  const scopes = { ...NONE }
  if (isRecord(v) && isRecord(v.scopes)) {
    for (const id of SCOPES) scopes[id] = v.scopes[id] === true
  }
  const webMethod =
    isRecord(v) && (v.webMethod === 'memory' || v.webMethod === 'export') ? v.webMethod : null
  const webAi =
    isRecord(v) && (WEB_AIS as readonly unknown[]).includes(v.webAi) ? (v.webAi as WebAiId) : null
  return { scopes, webMethod, webAi }
}

export const scopeStore = createStore<ScopeState>(readStored())

function save(): void {
  writeJson('session', STORAGE_KEYS.scopes, scopeStore.getState())
}

export function useScope<T>(selector: (s: ScopeState) => T): T {
  return useSyncExternalStore(
    scopeStore.subscribe,
    () => selector(scopeStore.getState()),
    () => selector(scopeStore.getState()),
  )
}

export function setScope(id: ScopeId, on: boolean): void {
  const s = scopeStore.getState()
  scopeStore.setState({ scopes: { ...s.scopes, [id]: on } })
  save()
}

export function setWebMethod(method: WebMethod | null): void {
  scopeStore.setState({ webMethod: method })
  save()
}

export function setWebAi(ai: WebAiId): void {
  scopeStore.setState({ webAi: ai })
  save()
}

export function anyScope(scopes: Scopes): boolean {
  return SCOPES.some((id) => scopes[id])
}

/** Test hook: a fresh page with nothing chosen (or `state`). */
export function resetScopeForTests(state: Partial<ScopeState> = {}): void {
  scopeStore.setState({ scopes: { ...NONE }, webMethod: null, webAi: null, ...state })
}
