/**
 * Turns the registry into what the player plays: stories whose
 * `available(vm)` is false are dropped (no blank pages, no progress segment),
 * and an act card is inserted wherever a new act (1, 2, 3) begins.
 */
import type { Act, StoryDefinition, ViewModel } from '@unwrapped/model'

import { duration } from '@/styles/motion'

import type { TimelineSpec } from './timeline'

export type CardAct = 1 | 2 | 3

export interface StoryItem {
  kind: 'story'
  key: string
  act: Act
  story: StoryDefinition
  /** Index among story items: the progress bar segment. */
  segment: number
}

export interface ActCardItem {
  kind: 'act'
  key: string
  act: CardAct
}

export type PlayerItem = StoryItem | ActCardItem

/** Act card length: 1.6s, or 3.2s for act 3 with its turn line (motion-grammar §8). */
export function actCardDuration(act: CardAct): number {
  return act === 3 ? duration.actCardLong : duration.actCard
}

export function timelineOf(item: PlayerItem): TimelineSpec {
  if (item.kind === 'act') return { kind: 'timed', durationMs: actCardDuration(item.act) }
  const d = item.story.duration
  return d === 'interactive' ? { kind: 'interactive' } : { kind: 'timed', durationMs: d }
}

function isAvailable(story: StoryDefinition, vm: ViewModel): boolean {
  try {
    return story.available(vm)
  } catch (error) {
    console.error(`[story-player] available() threw for "${story.id}"; skipping it`, error)
    return false
  }
}

export function buildPlaylist(stories: readonly StoryDefinition[], vm: ViewModel): PlayerItem[] {
  const items: PlayerItem[] = []
  let currentAct: Act | null = null
  let segment = 0
  for (const story of stories) {
    if (!isAvailable(story, vm)) continue
    if (story.act !== currentAct) {
      currentAct = story.act
      if (story.act !== 0) items.push({ kind: 'act', key: `act-${story.act}`, act: story.act })
    }
    items.push({ kind: 'story', key: story.id, act: story.act, story, segment: segment++ })
  }
  return items
}

export function storyItems(items: readonly PlayerItem[]): StoryItem[] {
  return items.filter((item): item is StoryItem => item.kind === 'story')
}

/** Next index going forward (act cards included). */
export function nextIndex(items: readonly PlayerItem[], index: number): number | null {
  return index + 1 < items.length ? index + 1 : null
}

/**
 * Previous index going back. Act cards are skipped going backwards: they
 * introduce what follows, so replaying one on the way back would be noise.
 */
export function prevIndex(items: readonly PlayerItem[], index: number): number | null {
  for (let i = index - 1; i >= 0; i--) if (items[i]?.kind === 'story') return i
  return null
}

/** Start of the next act: its act card when it has one. Null on the last act. */
export function nextActIndex(items: readonly PlayerItem[], index: number): number | null {
  const act = items[index]?.act
  for (let i = index + 1; i < items.length; i++) if (items[i]?.act !== act) return i
  return null
}

/** First story of the previous act (skipping its card). Null on the first act. */
export function prevActIndex(items: readonly PlayerItem[], index: number): number | null {
  const act = items[index]?.act
  let i = index
  while (i >= 0 && items[i]?.act === act) i--
  if (i < 0) return null
  const prevAct = items[i]?.act
  while (i > 0 && items[i - 1]?.act === prevAct) i--
  return items[i]?.kind === 'act' ? i + 1 : i
}

/** Scene for an item: an act card shows the scene of the first story it introduces. */
export function sceneSource(items: readonly PlayerItem[], index: number): StoryItem | null {
  for (let i = index; i < items.length; i++) {
    const item = items[i]
    if (item?.kind === 'story') return item
  }
  return null
}
