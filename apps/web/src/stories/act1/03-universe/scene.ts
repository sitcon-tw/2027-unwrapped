import type { ViewModel } from '@unwrapped/model'

import { actScene, languagePlanets } from '@/stories/common'

/**
 * Languages grow as planets along the disc; the largest is in focus (the
 * rest dim) and framed in Z2, a little above the middle.
 */
export function universeScene(vm: ViewModel) {
  return actScene(vm, {
    act: 1,
    planets: languagePlanets(vm),
    focus: { target: 'planet', index: 0 },
    camera: { center: { x: 0, y: -0.4 }, zoom: 0.75 },
    orbits: vm.meta.has.agent ? 1 : 0,
  })
}
