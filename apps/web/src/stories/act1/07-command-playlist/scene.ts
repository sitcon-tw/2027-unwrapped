import type { UniverseScene, ViewModel } from '@unwrapped/model'

import { actScene } from '@/stories/common'

import { playlistValue } from './model'

/** Waiting: the galaxy's outer ring turns slowly (the shell's picture). */
export function guessScene(vm: ViewModel): UniverseScene {
  return actScene(vm, {
    act: 1,
    camera: { center: { x: 0, y: 0 }, zoom: 0.8, rotation: 12 },
    nebula: 0.6,
    orbits: 2,
  })
}

/**
 * Reveal: the top commands become small stars ranked by count, #1 brightest.
 * The renderer draws four bodies, so the stars are the top four.
 */
export function revealScene(vm: ViewModel): UniverseScene {
  const p = playlistValue(vm)
  const top = p?.top.slice(0, 4) ?? []
  const most = Math.max(1, top[0]?.count ?? 1)
  return actScene(vm, {
    act: 1,
    camera: { center: { x: 0, y: 0 }, zoom: 0.9, rotation: 0 },
    nebula: 0.5,
    orbits: 0,
    planets: top.map((c, i) => ({
      center: { x: 0.95 - i * 0.12, y: -1.05 + i * 0.62 },
      radius: 0.05 + 0.09 * Math.sqrt(c.count / most),
      halftone: i === 0 ? 0.95 : 0.55 - i * 0.08,
      color: i === 0 ? 'cream' : 'celestial',
    })),
    focus: top.length > 0 ? { target: 'overview' } : undefined,
  })
}
