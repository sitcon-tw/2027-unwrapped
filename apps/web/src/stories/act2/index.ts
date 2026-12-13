import type { StoryDefinition } from '@unwrapped/model'

// ── C3: act 2's agent part (2.1–2.8; skipped without agent data) ──
import { agentLineupStory } from './01-lineup'
import { angerReasonsStory } from './02-anger'
import { collabStylesStory } from './03-collab'
import { mostlyHarmlessStory } from './04-leak'
import { agentPersonaStory } from './05-persona'
import { universeTwinStory } from './06-twin'
import { threeWhysStory } from './06a-three-whys'
import { verdictStory } from './06b-verdict'

export const act2Stories: readonly StoryDefinition[] = [
  agentLineupStory,
  angerReasonsStory,
  collabStylesStory,
  mostlyHarmlessStory,
  agentPersonaStory,
  universeTwinStory,
  // The agent's own close: how you questioned it, then its verdict on you.
  threeWhysStory,
  verdictStory,
]

// ── act 2 from a web AI's memory, closed by its own verdict: after the agent stories, or alone
// (not agent data, so not skipped with them) ──
export { memoryStories } from './07-memory'
