import type { ViewModel } from '@unwrapped/model'

import { actScene } from '@/stories/common'

/** Middle distance, every commit lit: the whole year at once behind its chart. */
export function yearScene(vm: ViewModel) {
  return actScene(vm, {
    act: 1,
    camera: { center: { x: 0, y: -0.3 }, zoom: 1 },
    orbits: vm.meta.has.agent ? 1 : 0,
    nebula: 0.4,
    litRatio: 1,
  })
}
