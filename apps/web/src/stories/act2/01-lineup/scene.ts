import type { ViewModel } from '@unwrapped/model'

import { act2Scene } from '../common'

/**
 * 2.1: your planet in the middle; the orbits (one per agent) are drawn over it
 * in the DOM, where their dots and line styles can carry data.
 */
export function lineupScene(vm: ViewModel) {
  return act2Scene(vm)
}
