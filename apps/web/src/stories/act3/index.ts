import type { StoryDefinition } from '@unwrapped/model'

import { bringQuestionStory } from './03-bring-question'
import { creditsStory } from './04-credits'

/**
 * Act 3, QUESTION (Signal Pink): the act card comes from the player. The three whys and the
 * verdicts close their own part of act 2 (agent, web AI), so act 3 is only what everyone shares:
 * bring your question, then the credits.
 */
export const act3Stories: readonly StoryDefinition[] = [bringQuestionStory, creditsStory]
