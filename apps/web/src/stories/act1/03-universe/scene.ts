import type { ViewModel } from '@unwrapped/model'

import { actScene, languagePlanets } from '@/stories/common'

/** Overall zoom of 1.3's frame, whatever the largest planet's size. */
export const UNIVERSE_FRAME_ZOOM = 0.85

/**
 * Languages grow as planets along the disc; the largest is in focus (the
 * rest dim) and framed in Z2, a little above the middle. Planet focus zooms
 * by 0.5 / radius, so the camera zoom undoes that: every slot stays in frame
 * however large the top language is.
 */
export function universeScene(vm: ViewModel) {
  const planets = languagePlanets(vm)
  const r0 = planets[0]?.radius ?? 0.5
  return actScene(vm, {
    act: 1,
    planets,
    focus: { target: 'planet', index: 0 },
    camera: { center: { x: 0, y: -0.4 }, zoom: (UNIVERSE_FRAME_ZOOM * r0) / 0.5 },
    orbits: vm.meta.has.agent ? 1 : 0,
  })
}
