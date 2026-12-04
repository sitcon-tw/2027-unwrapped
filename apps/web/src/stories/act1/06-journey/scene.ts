import type { ViewModel } from '@unwrapped/model'

import { actScene } from '@/stories/common'

import { journeyRepos, journeyValue } from './model'

/** Planet rows line up with the timeline's three tracks: planet left, track to the right. */
export const ROW_PLANETS = [
  { x: -1.15, y: -0.32 },
  { x: -1.15, y: 0.1 },
  { x: -1.15, y: 0.52 },
] as const

const COLORS = ['celestial', 'orbit', 'lavender'] as const

/** Three repo planets rise from the disc and line up in a column. */
export function journeyScene(vm: ViewModel) {
  const j = journeyValue(vm)
  const repos = j ? journeyRepos(j) : []
  const most = Math.max(1, ...repos.map((r) => r.commits))
  return actScene(vm, {
    act: 1,
    camera: { center: { x: -0.2, y: 0 }, zoom: 1.05 },
    nebula: 0.7,
    orbits: 0,
    planets: repos.map((r, i) => ({
      center: { ...ROW_PLANETS[i]! },
      radius: 0.07 + 0.07 * Math.sqrt(r.commits / most),
      halftone: i === 0 ? 0.85 : 0.65,
      color: COLORS[i]!,
    })),
  })
}
