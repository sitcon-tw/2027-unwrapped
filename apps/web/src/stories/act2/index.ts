import type { StoryDefinition } from '@unwrapped/model'

// ── C3: act 2 (2.1–2.6; the whole act is skipped without agent data) ──
import { agentLineupStory } from './01-lineup'
import { angerReasonsStory } from './02-anger'
import { collabStylesStory } from './03-collab'
import { mostlyHarmlessStory } from './04-leak'
import { agentPersonaStory } from './05-persona'
import { universeTwinStory } from './06-twin'

export const act2Stories: readonly StoryDefinition[] = [
  agentLineupStory,
  angerReasonsStory,
  collabStylesStory,
  mostlyHarmlessStory,
  agentPersonaStory,
  universeTwinStory,
]

// ── act 2 from a web AI's memory: after the agent stories, or alone (not agent data, so not
// skipped with them) ──
export { memoryStories } from './07-memory'
