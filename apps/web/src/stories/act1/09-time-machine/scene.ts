import type { UniverseScene, ViewModel } from '@unwrapped/model'

import { actScene } from '@/stories/common'

import { timeMachineValue } from './model'

/**
 * The camera pulls far back: this year's galaxy shrinks to a point, and
 * last years' "old galaxies" sit beside it as dim dots in a line. The
 * renderer draws four bodies: this year and up to three years before it.
 */
export function timeMachineScene(vm: ViewModel): UniverseScene {
  const t = timeMachineValue(vm)
  const years = Math.min(4, t ? t.byYear.length : 1)
  const planets: UniverseScene['planets'] = Array.from({ length: years }, (_, i) => ({
    center: { x: 0.9 - i * 0.75, y: 1.1 - i * 0.18 },
    radius: i === 0 ? 0.22 : 0.14,
    halftone: i === 0 ? 0.8 : 0.3,
    color: i === 0 ? 'celestial' : 'orbit',
  }))
  return actScene(vm, {
    act: 1,
    camera: { center: { x: -0.4, y: 0.6 }, zoom: 0.45 },
    nebula: 0.4,
    orbits: 0,
    planets,
  })
}
