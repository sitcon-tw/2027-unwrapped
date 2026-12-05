import type { ViewModel } from '@unwrapped/model'

import { actScene } from '@/stories/common'

/** The universe steps back to 30% so the illustration's halftone takes over. */
export function placeScene(vm: ViewModel) {
  return actScene(vm, {
    act: 1,
    camera: { center: { x: 0, y: -0.4 }, zoom: 1.1 },
    nebula: 0.3,
    orbits: 0,
    litRatio: 0.3,
  })
}
