// Single source of the "does this story play" decision. Story components import
// `available` from here so every skip rule lives in one file (data-matrix §2 "跳過").

import type { StoryId, StoryServices, ViewModel } from './types'

/**
 * Act 2's agent part, closed by the three whys and the agent's verdict: without agent data none
 * of it plays. The web AI's memory stories (and their verdict) are not agent data; they play
 * on their own when the person brought only that. With neither, no act card either (the player
 * only inserts one before a story that plays) and the person goes from act 1 straight to act 3.
 */
const AGENT_ACT: ReadonlySet<StoryId> = new Set<StoryId>([
  'agent-lineup',
  'anger-reasons',
  'collab-styles',
  'mostly-harmless',
  'agent-persona',
  'universe-twin',
  'three-whys',
  'agent-verdict',
])

/**
 * True when the story has data to show. Rules beyond `vm[id].ok`:
 * - act 2's agent part (2.1–2.8) also needs agent data, see AGENT_ACT.
 * - universe-twin additionally depends on live backend state; see `availableWithServices`.
 */
export function available(vm: ViewModel, id: StoryId): boolean {
  const section = vm[id]
  if (!section.ok) return false
  if (AGENT_ACT.has(id)) return vm.meta.has.agent
  return true
}

/**
 * Render-time check for stories that also need backend state (story 2.6): the twins feature
 * must be on, the backend online, and the user must not have declined this session.
 */
export function availableWithServices(
  vm: ViewModel,
  id: StoryId,
  services: Pick<StoryServices, 'features' | 'backendStatus' | 'twin'>,
): boolean {
  if (!available(vm, id)) return false
  if (id !== 'universe-twin') return true
  return (
    services.features.twins &&
    services.backendStatus !== 'offline' &&
    services.twin.status !== 'declined'
  )
}

/** `available` curried per story, for StoryDefinition.available. */
export const availableFor =
  (id: StoryId) =>
  (vm: ViewModel): boolean =>
    available(vm, id)

/** Why a story is skipped, or null when it plays (decision table, debugging). */
export function skipReason(vm: ViewModel, id: StoryId): string | null {
  const section = vm[id]
  if (!section.ok) return section.reason
  if (!available(vm, id)) return 'module-off'
  return null
}
