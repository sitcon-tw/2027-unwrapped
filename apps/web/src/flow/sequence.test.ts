import { describe, expect, it } from 'vitest'

import {
  adoptedScope,
  afterScope,
  indicatorParts,
  neighbours,
  scopeOfStep,
  stepsFor,
} from './sequence'

const all = { github: true, local: true, web: true }

describe('stepsFor', () => {
  it('starts with the scopes and follows the flow order', () => {
    expect(stepsFor(all)).toEqual([
      'scope',
      'github',
      'prompt',
      'paste',
      'data',
      'memory',
      'memory-paste',
    ])
    expect(stepsFor({ github: false, local: false, web: true })).toEqual([
      'scope',
      'memory',
      'memory-paste',
    ])
  })
})

describe('navigation', () => {
  const steps = stepsFor(all)

  it('finds the neighbours; the stories come after the last step', () => {
    expect(neighbours(steps, 'github')).toEqual({ prev: 'scope', next: 'prompt' })
    expect(neighbours(steps, 'memory')).toEqual({ prev: 'data', next: 'memory-paste' })
    expect(neighbours(steps, 'memory-paste')).toEqual({ prev: 'memory', next: null })
  })

  it('skips a whole part', () => {
    expect(afterScope(steps, 'local')).toBe('memory')
    expect(afterScope(stepsFor({ ...all, web: false }), 'local')).toBeNull()
  })

  it('lights the chosen parts in order', () => {
    expect(indicatorParts({ github: false, local: true, web: true })).toEqual([
      'scope',
      'local',
      'web',
    ])
    expect(scopeOfStep('memory-paste')).toBe('web')
  })

  it('adopts the part a linked step belongs to', () => {
    expect(adoptedScope('memory')).toBe('web')
    expect(adoptedScope('scope')).toBeNull()
  })
})
