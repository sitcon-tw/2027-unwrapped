import type { UniverseScene, ViewModel } from '@unwrapped/model'

import { actScene } from '@/stories/common'

/** Far from the galaxy, nothing lit yet; the page lights it at the jump (storyboard P0). */
export function prologueScene(vm: ViewModel): UniverseScene {
  return actScene(vm, { act: 0, camera: { zoom: 0.55 }, nebula: 0.7, litRatio: 0 })
}

/** Riser beat: camera dives toward the disc and shifts to Act 1's Orbit Blue before EXPLORE. */
export function prologueDiveScene(vm: ViewModel): UniverseScene {
  return actScene(vm, {
    act: 1,
    camera: { zoom: 0.92 },
    nebula: 1.35,
    orbits: 2,
    litRatio: 1,
  })
}
