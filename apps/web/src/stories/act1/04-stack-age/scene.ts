import type { ViewModel } from '@unwrapped/model'

import { actScene, languagePlanets } from '@/stories/common'

/** The camera eases back; starlight dims and warms ("light from the past"). */
export function techAgeScene(vm: ViewModel) {
  return actScene(vm, {
    act: 1,
    planets: languagePlanets(vm),
    camera: { center: { x: 0, y: -0.2 }, zoom: 0.85 },
    nebula: 0.55,
    orbits: vm.meta.has.agent ? 1 : 0,
    palette: { primary: 'celestial', secondary: 'orbit', accent: 'cream' },
  })
}
