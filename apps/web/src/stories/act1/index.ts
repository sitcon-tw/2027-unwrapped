// Prologue (act 0) lives in act1 with the rest of the first act.
// C2a and C2b each append their own section below; neither edits the other's.
import type { StoryDefinition } from '@unwrapped/model'

// ── C2a: prologue and stories 1.1–1.4 ───────────────────────────────────────
import { prologueStory } from './00-prologue'
import { firstAnswerStory } from './01-first-answer'
import { yearOfAnswersStory } from './02-year-of-answers'
import { monthGuessStory } from './02a-month-guess'
import { universeStory } from './03-universe'
import { stackAgeStory } from './04-stack-age'

const c2aStories: readonly StoryDefinition[] = [
  prologueStory,
  firstAnswerStory,
  monthGuessStory,
  yearOfAnswersStory,
  universeStory,
  stackAgeStory,
]
// ── end C2a ─────────────────────────────────────────────────────────────────

// ── C2b: stories 1.5–1.10 ───────────────────────────────────────────────────
import { topProjectStory } from './05-top-project'
import { journeyStory } from './06-journey'
import { commandPlaylistStory } from './07-command-playlist'
import { openSourceStory } from './08-open-source'
import { timeMachineStory } from './09-time-machine'
import { celebrityStory } from './10-celebrity'

const c2bStories: readonly StoryDefinition[] = [
  topProjectStory,
  journeyStory,
  commandPlaylistStory,
  openSourceStory,
  timeMachineStory,
  celebrityStory,
]
// ── end C2b ─────────────────────────────────────────────────────────────────

export const act1Stories: readonly StoryDefinition[] = [...c2aStories, ...c2bStories]
