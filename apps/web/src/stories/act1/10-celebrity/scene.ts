import type { UniverseScene, ViewModel } from '@unwrapped/model'

import { actScene } from '@/stories/common'

import { celebrityValue, topMatches } from './model'

/** Constellation points for #1, #2, #3: #1 at the top, brightest. */
const STARS = [
  { x: 0.1, y: -1.05 },
  { x: 0.95, y: -0.55 },
  { x: -0.85, y: -0.65 },
] as const

/**
 * Three stars join into a constellation (the celebrity's work style). `lit`
 * is how many cards have flipped (#3 first): each star lights as its card
 * turns over.
 */
export function celebrityScene(vm: ViewModel, lit = 0): UniverseScene {
  const c = celebrityValue(vm)
  const n = c ? topMatches(c).length : 0
  const planets: UniverseScene['planets'] = Array.from({ length: n }, (_, i) => {
    // Card #i flips as number (n - i) of n.
    const on = lit >= n - i
    return {
      center: { ...STARS[i]! },
      radius: i === 0 ? 0.12 : 0.08,
      halftone: on ? (i === 0 ? 1 : 0.75) : 0.2,
      color: on ? (i === 0 ? 'cream' : 'celestial') : 'orbit',
    }
  })
  return actScene(vm, {
    act: 1,
    camera: { center: { x: 0, y: -0.2 }, zoom: 1 },
    nebula: 0.7,
    orbits: lit >= n && n > 0 ? 1 : 0,
    planets,
  })
}
