import { describe, expect, it } from 'vitest'

import { afterScope, indicatorParts, neighbours, scopeOfStep, stepsFor } from './sequence'

const all = { github: true, local: true, web: true }

describe('stepsFor', () => {
  it('starts with the scopes and follows the flow order', () => {
    expect(stepsFor(all, 'memory')).toEqual([
      'scope',
      'github',
      'prompt',
      'paste',
      'data',
      'web',
      'memory',
      'memory-paste',
    ])
    expect(stepsFor({ github: false, local: false, web: true }, 'export')).toEqual([
      'scope',
      'web',
      'export',
    ])
  })

  it('keeps the web part to one step until a method is picked', () => {
    expect(stepsFor({ github: true, local: false, web: true }, null)).toEqual([
      'scope',
      'github',
      'web',
    ])
  })
})

describe('navigation', () => {
  const steps = stepsFor(all, 'export')

  it('finds the neighbours; the stories come after the last step', () => {
    expect(neighbours(steps, 'github')).toEqual({ prev: 'scope', next: 'prompt' })
    expect(neighbours(steps, 'export')).toEqual({ prev: 'web', next: null })
  })

  it('skips a whole part', () => {
    expect(afterScope(steps, 'local')).toBe('web')
    expect(afterScope(stepsFor({ ...all, web: false }, null), 'local')).toBeNull()
  })

  it('lights the chosen parts in order', () => {
    expect(indicatorParts({ github: false, local: true, web: true })).toEqual([
      'scope',
      'local',
      'web',
    ])
    expect(scopeOfStep('memory-paste')).toBe('web')
  })
})
