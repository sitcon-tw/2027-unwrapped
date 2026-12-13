import type { UniverseScene, ViewModel } from '@unwrapped/model'

import { act2Scene } from '../common/scene'
import type { VerdictSource } from './model'

/**
 * The verdict closes its part of act 2 in act 2's sky, every orbit lit and picking up Signal
 * Pink: now it is the one judging. The black hole stays for act 3 (it first appears on X3).
 * The web AI's sky is a little quieter, like the rest of its pages.
 */
export function verdictScene(vm: ViewModel, source: VerdictSource = 'agent'): UniverseScene {
  return act2Scene(vm, {
    orbits: source === 'memory' ? 2 : 3,
    litRatio: source === 'memory' ? 0.7 : 0.9,
    nebula: source === 'memory' ? 0.7 : 1,
    palette: { accent: 'signal' },
  })
}
