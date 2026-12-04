import { act1Stories } from './act1/index'
import { act2Stories } from './act2/index'
import { act3Stories } from './act3/index'

// TODO(A0): replace with the real StoryDefinition contract.
export type StoryDefinition = unknown

export const stories: readonly StoryDefinition[] = [...act1Stories, ...act2Stories, ...act3Stories]
