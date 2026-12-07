// The six module switches of F2 and what they mean for the story count.

import type { MemoryStoryId, StoryId } from '@unwrapped/model'

/** Collector modules, in prompt (and payload key) order. */
export const LOCAL_MODULES = ['git', 'agent', 'shell', 'semantic', 'leaks'] as const
export type LocalModule = (typeof LOCAL_MODULES)[number]

/** Collector modules with their own switch. The leak scan has none: it follows `agent`. */
export const SWITCHED_MODULES = [
  'git',
  'agent',
  'shell',
  'semantic',
] as const satisfies readonly LocalModule[]

/** Every switch on F2: GitHub (OAuth, not in the string) plus the collector modules. */
export const MODULES = ['github', ...LOCAL_MODULES] as const
export type ModuleId = (typeof MODULES)[number]

export type ModuleSelection = Record<ModuleId, boolean>

export const ALL_ON: ModuleSelection = {
  github: true,
  git: true,
  agent: true,
  shell: true,
  semantic: true,
  leaks: true,
}

/** "我沒有 agent": semantic analysis is off and cannot be turned on (storyboard F2). */
export function initialSelection(noAgent: boolean): ModuleSelection {
  return noAgent ? { ...ALL_ON, semantic: false } : { ...ALL_ON }
}

/** Collector modules switched on, in prompt order. */
export function enabledLocalModules(sel: ModuleSelection): LocalModule[] {
  return LOCAL_MODULES.filter((m) => sel[m])
}

/**
 * Which switches a story needs (any one of them), from the skip column of storyboard §0.6.
 * An empty list means the story plays whatever is switched on. The memory stories come from
 * the web AI, not from these switches, so they are not counted here.
 */
const NEEDS: Record<Exclude<StoryId, MemoryStoryId>, readonly ModuleId[]> = {
  'prologue-computing': [],
  'first-answer': ['git', 'agent'],
  'month-guess': ['git', 'github'],
  'year-in-answers': ['git'],
  'universe-composition': ['git'],
  'tech-age': ['git', 'shell'],
  'top-project': ['git'],
  'answer-journeys': ['git'],
  'command-playlist': ['shell'],
  'open-source': ['github'],
  'time-machine': ['github'],
  'celebrity-match': ['git'],
  'agent-lineup': ['agent'],
  'anger-reasons': ['semantic'],
  'collab-styles': ['semantic'],
  'mostly-harmless': ['leaks'],
  'agent-persona': ['agent'],
  'universe-twin': ['agent'],
  'three-whys': ['agent'],
  'agent-verdict': ['semantic'],
  'bring-your-question': [],
  credits: [],
}

/** Stories that can play with this selection (an upper bound: data thresholds may skip more). */
export function storyCount(sel: ModuleSelection): number {
  let n = 0
  for (const needs of Object.values(NEEDS)) {
    if (needs.length === 0 || needs.some((m) => sel[m])) n++
  }
  return n
}

/**
 * What actually runs: GitHub counts only with a confirmed snapshot, and semantic analysis needs
 * an agent to run it (the terminal path has none).
 */
export function effectiveSelection(
  sel: ModuleSelection,
  { github, semanticUnavailable }: { github: boolean; semanticUnavailable: boolean },
): ModuleSelection {
  return { ...sel, github, semantic: sel.semantic && !semanticUnavailable }
}
