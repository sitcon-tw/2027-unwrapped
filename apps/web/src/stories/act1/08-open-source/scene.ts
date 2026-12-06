import type { UniverseScene, ViewModel } from '@unwrapped/model'

import { actScene } from '@/stories/common'

import { openSourceValue } from './model'

/**
 * The camera pulls slightly outward: your own star sits lower-left while up to
 * four external stars (the open-source repos you contributed to) glow in the
 * outer field, bridging into the wider GitHub timeline in story 1.9.
 */
export function openSourceScene(vm: ViewModel): UniverseScene {
  const o = openSourceValue(vm)
  const externalCount = Math.min(4, Math.max(1, o?.externalRepos.length ?? 1))
  const positions = [
    { x: 0.65, y: 0.72 },
    { x: 0.95, y: 0.15 },
    { x: 0.32, y: 1.05 },
    { x: -0.35, y: 0.92 },
  ]
  const planets: UniverseScene['planets'] = [
    {
      center: { x: -0.55, y: -0.25 },
      radius: 0.24,
      halftone: 0.85,
      color: 'orbit',
    },
    ...positions.slice(0, externalCount).map((center, i): UniverseScene['planets'][number] => ({
      center,
      radius: i === 0 ? 0.2 : 0.13,
      halftone: i === 0 ? 0.75 : 0.45,
      color: i === 0 ? 'celestial' : 'cream',
    })),
  ]
  return actScene(vm, {
    act: 1,
    camera: { center: { x: 0.1, y: 0.25 }, zoom: 0.62 },
    nebula: 0.55,
    orbits: Math.min(3, externalCount),
    planets,
  })
}
