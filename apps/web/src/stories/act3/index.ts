import type { StoryDefinition } from '@unwrapped/model'

import { threeWhysStory } from './01-three-whys'
import { verdictStory } from './02-verdict'
import { bringQuestionStory } from './03-bring-question'
import { creditsStory } from './04-credits'

/** Act 3, QUESTION (Signal Pink): the act card comes from the player. */
export const act3Stories: readonly StoryDefinition[] = [
  threeWhysStory,
  verdictStory,
  bringQuestionStory,
  creditsStory,
]
