// Prologue (act 0) lives in act1 with the rest of the first act.
// C2a and C2b each append their own section below; neither edits the other's.
import type { StoryDefinition } from '@unwrapped/model'

// ── C2a: prologue and stories 1.1–1.4 ───────────────────────────────────────
import { prologueStory } from './00-prologue'
import { firstAnswerStory } from './01-first-answer'
import { yearOfAnswersStory } from './02-year-of-answers'
import { universeStory } from './03-universe'
import { stackAgeStory } from './04-stack-age'

const c2aStories: readonly StoryDefinition[] = [
  prologueStory,
  firstAnswerStory,
  yearOfAnswersStory,
  universeStory,
  stackAgeStory,
]
// ── end C2a ─────────────────────────────────────────────────────────────────

export const act1Stories: readonly StoryDefinition[] = [...c2aStories]
