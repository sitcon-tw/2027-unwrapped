import type { ViewModel } from '@unwrapped/model'

import { actScene } from '@/stories/common'

import { LIT_FROM } from './model'

/** Middle distance; particles start at 15% lit and light with the count-up. */
export function yearScene(vm: ViewModel, lit = LIT_FROM) {
  return actScene(vm, {
    act: 1,
    camera: { center: { x: 0, y: -0.3 }, zoom: 1 },
    orbits: vm.meta.has.agent ? 1 : 0,
    litRatio: lit,
  })
}
