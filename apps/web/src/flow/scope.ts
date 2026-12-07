// F2 範圍: which parts of the year the person wants to open (GitHub, the coding agents on their
// computer, web AI chats), and for the web AI, which AI the memory prompt is for. The steps of
// /start follow from these choices (sequence.ts). Choices only, no data: kept in sessionStorage
// so they survive the GitHub sign-in's full-page redirect.

import { useSyncExternalStore } from 'react'

import { readJson, STORAGE_KEYS, writeJson } from '@/data/storage'
import { createStore } from '@/data/store'

export const SCOPES = ['github', 'local', 'web'] as const
export type ScopeId = (typeof SCOPES)[number]
export type Scopes = Record<ScopeId, boolean>

/** The web AIs the memory prompt has a hint for; `other` asks the AI to name itself. */
export const WEB_AIS = ['chatgpt', 'claude', 'gemini', 'other'] as const
export type WebAiId = (typeof WEB_AIS)[number]

export interface ScopeState {
  scopes: Scopes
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
  const webAi =
    isRecord(v) && (WEB_AIS as readonly unknown[]).includes(v.webAi) ? (v.webAi as WebAiId) : null
  return { scopes, webAi }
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

export function setWebAi(ai: WebAiId): void {
  scopeStore.setState({ webAi: ai })
  save()
}

export function anyScope(scopes: Scopes): boolean {
  return SCOPES.some((id) => scopes[id])
}

/** Test hook: a fresh page with nothing chosen (or `state`). */
export function resetScopeForTests(state: Partial<ScopeState> = {}): void {
  scopeStore.setState({ scopes: { ...NONE }, webAi: null, ...state })
}
