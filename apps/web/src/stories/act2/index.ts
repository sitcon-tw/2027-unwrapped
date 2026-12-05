import type { StoryDefinition } from '@unwrapped/model'

// ── C3: act 2 (2.1–2.6; 2.0 plays in 2.1's slot when there is no agent data) ──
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
