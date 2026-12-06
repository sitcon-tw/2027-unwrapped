import type { ViewModel } from '@unwrapped/model'

import { actScene, languagePlanets } from '@/stories/common'

/**
 * The languages stay planets, but far back and off to the side: the page's picture is now the
 * number and the bars, and the planets only echo them.
 */
export function universeScene(vm: ViewModel) {
  return actScene(vm, {
    act: 1,
    planets: languagePlanets(vm),
    focus: { target: 'overview' },
    camera: { center: { x: 0.35, y: -0.6 }, zoom: 0.7 },
    nebula: 0.4,
    orbits: vm.meta.has.agent ? 1 : 0,
  })
}
