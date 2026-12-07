import { MEMORY_STORY_IDS, STORY_IDS } from '@unwrapped/model'
import { describe, expect, it } from 'vitest'

import { ALL_ON, initialSelection, storyCount } from './modules'

// The memory stories come from the web AI, not from these switches.
const COUNTED = STORY_IDS.length - MEMORY_STORY_IDS.length

describe('modules', () => {
  it('counts every story with everything on', () => {
    expect(storyCount(ALL_ON)).toBe(COUNTED)
  })

  it('loses stories as modules go off', () => {
    const none = {
      github: false,
      git: false,
      agent: false,
      shell: false,
      semantic: false,
      leaks: false,
    }
    expect(storyCount(none)).toBe(3) // prologue, bring-your-question, credits
    expect(storyCount({ ...ALL_ON, semantic: false })).toBe(COUNTED - 3)
  })

  it('turns semantic off for the no-agent entry', () => {
    expect(initialSelection(true).semantic).toBe(false)
    expect(initialSelection(false).semantic).toBe(true)
  })
})
