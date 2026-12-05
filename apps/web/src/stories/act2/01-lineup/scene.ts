import type { ViewModel } from '@unwrapped/model'

import { act2Scene } from '../common'
import { isSolo } from './model'

/**
 * 2.1: your planet in the middle; the orbits (one per agent) are drawn over it
 * in the DOM, where their dots and line styles can carry data. 2.0: the same
 * planet, denser and brighter, with no orbits at all.
 */
export function lineupScene(vm: ViewModel) {
  return isSolo(vm) ? act2Scene(vm, { halftone: 1, nebula: 1.2 }) : act2Scene(vm)
}
