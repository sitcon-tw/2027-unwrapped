// Single source of the "does this story play" decision. Story components import
// `available` from here so every skip rule lives in one file (data-matrix §2 "跳過").

import type { StoryId, StoryServices, ViewModel } from './types'

/**
 * True when the story has data to show. Rules beyond `vm[id].ok`:
 * - mostly-harmless also needs agent data: without it act 2 is replaced by interlude 2.0
 *   (storyboard X2); the section still exists for the Leak mini card.
 * - universe-twin additionally depends on live backend state; see `availableWithServices`.
 */
export function available(vm: ViewModel, id: StoryId): boolean {
  const section = vm[id]
  if (!section.ok) return false
  switch (id) {
    case 'mostly-harmless':
      return vm.meta.has.agent
    default:
      return true
  }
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
