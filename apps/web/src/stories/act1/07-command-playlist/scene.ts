import type { UniverseScene, ViewModel } from '@unwrapped/model'

import { actScene } from '@/stories/common'
import { MAX_PLANETS } from '@/universe/state'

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
 * Reveal: the top commands become small stars ranked by count, #1 brightest. One star per
 * listed command (up to the renderer's 10 bodies), in a gentle column that keeps rank order.
 */
export function revealScene(vm: ViewModel): UniverseScene {
  const p = playlistValue(vm)
  const top = p?.top.slice(0, MAX_PLANETS) ?? []
  const step = top.length > 1 ? 1.9 / (top.length - 1) : 0
  const most = Math.max(1, top[0]?.count ?? 1)
  return actScene(vm, {
    act: 1,
    camera: { center: { x: 0, y: 0 }, zoom: 0.9, rotation: 0 },
    nebula: 0.5,
    orbits: 0,
    planets: top.map((c, i) => ({
      center: {
        x: 0.95 - 0.04 * Math.sin((i / Math.max(1, top.length - 1)) * Math.PI),
        y: -1.0 + i * step,
      },
      radius:
        (top.length > 4 ? 0.035 : 0.05) +
        (top.length > 4 ? 0.06 : 0.09) * Math.sqrt(c.count / most),
      halftone: i === 0 ? 0.95 : Math.max(0.25, 0.55 - i * 0.035),
      color: i === 0 ? 'cream' : 'celestial',
    })),
    focus: top.length > 0 ? { target: 'overview' } : undefined,
  })
}
