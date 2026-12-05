import { STORY_IDS } from '@unwrapped/model'
import { describe, expect, it } from 'vitest'

import { ALL_ON, initialSelection, storyCount } from './modules'

describe('modules', () => {
  it('counts every story with everything on', () => {
    expect(storyCount(ALL_ON)).toBe(STORY_IDS.length)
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
    expect(storyCount({ ...ALL_ON, semantic: false })).toBe(STORY_IDS.length - 3)
  })

  it('turns semantic off for the no-agent entry', () => {
    expect(initialSelection(true).semantic).toBe(false)
    expect(initialSelection(false).semantic).toBe(true)
  })
})
