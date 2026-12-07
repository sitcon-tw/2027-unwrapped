import type { StoryDefinition } from '@unwrapped/model'

import { act1Stories } from './act1/index'
import { act2Stories, memoryStories } from './act2/index'
import { act3Stories } from './act3/index'

export type { StoryDefinition } from '@unwrapped/model'

/** All stories in play order: prologue and act 1, then act 2 (agent, then web AI memory), then act 3. */
export const stories: readonly StoryDefinition[] = [
  ...act1Stories,
  ...act2Stories,
  ...memoryStories,
  ...act3Stories,
]
