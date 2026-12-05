import type { RelationshipCode, UniverseScene, ViewModel } from '@unwrapped/model'

import { actScene } from '@/stories/common'

type Planets = UniverseScene['planets']

/** Planet arrangements per type (storyboard 1.5), below the badge's band. */
const ARRANGEMENTS: Record<RelationshipCode, Planets> = {
  // Many small planets, each on its own.
  SINGLE: [
    { center: { x: -0.85, y: 0.55 }, radius: 0.12, halftone: 0.6, color: 'celestial' },
    { center: { x: 0.7, y: 0.9 }, radius: 0.1, halftone: 0.55, color: 'orbit' },
    { center: { x: -0.3, y: 1.25 }, radius: 0.09, halftone: 0.5, color: 'lavender' },
    { center: { x: 0.95, y: -0.2 }, radius: 0.11, halftone: 0.55, color: 'celestial' },
  ],
  // One big planet.
  STEADY: [{ center: { x: 0, y: 0.7 }, radius: 0.5, halftone: 0.85, color: 'celestial' }],
  // Two planets close enough to circle each other.
  TRIANGLE: [
    { center: { x: -0.28, y: 0.75 }, radius: 0.26, halftone: 0.8, color: 'celestial' },
    { center: { x: 0.3, y: 0.62 }, radius: 0.22, halftone: 0.75, color: 'lavender' },
  ],
  // Planets at the two ends of the disc.
  LONG_DISTANCE: [
    { center: { x: -1.05, y: 0.85 }, radius: 0.22, halftone: 0.75, color: 'celestial' },
    { center: { x: 1.05, y: -0.1 }, radius: 0.22, halftone: 0.75, color: 'orbit' },
  ],
  // One dark planet that lights up again (the in-story beat, see LINGERING_LIT).
  ON_AND_OFF: [{ center: { x: 0, y: 0.75 }, radius: 0.34, halftone: 0.2, color: 'navy' }],
  // Overlapping planets on knotted orbits.
  COMPLICATED: [
    { center: { x: -0.15, y: 0.7 }, radius: 0.24, halftone: 0.7, color: 'celestial' },
    { center: { x: 0.18, y: 0.82 }, radius: 0.2, halftone: 0.7, color: 'lavender' },
    { center: { x: 0.02, y: 0.5 }, radius: 0.14, halftone: 0.6, color: 'orbit' },
  ],
}

/** ON_AND_OFF: the planet as it relights when the badge lands. */
export const LINGERING_LIT: Planets = [
  { center: { x: 0, y: 0.75 }, radius: 0.34, halftone: 0.85, color: 'celestial' },
]

export function relationScene(vm: ViewModel, code: RelationshipCode | null, relit = false) {
  const planets = code === 'ON_AND_OFF' && relit ? LINGERING_LIT : code ? ARRANGEMENTS[code] : []
  const scene = actScene(vm, {
    act: 1,
    planets,
    camera: { center: { x: 0, y: 0.1 }, zoom: 1 },
    orbits: code === 'COMPLICATED' ? 3 : vm.meta.has.agent ? 1 : 0,
    nebula: 0.8,
  })
  // Knotted: the orbit plane tilts steeply so the rings cross each other.
  return code === 'COMPLICATED' ? { ...scene, orbits: { count: 3, tilt: 68 } } : scene
}
