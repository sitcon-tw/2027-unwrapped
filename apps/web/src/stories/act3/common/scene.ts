/**
 * Act 3 universe (storyboard §0.5, X3–3.4): the camera turns from the planet to the galaxy
 * centre, where the black hole (unanswered questions) sits. Neighbouring stories change only
 * the black hole's size, its swirl and the camera, so the tweens between them stay short.
 */
import type { UniverseScene, ViewModel } from '@unwrapped/model'

import { actScene } from '@/stories/common'

const CENTRE = { x: 0, y: 0 }

function blackHoleScene(
  vm: ViewModel,
  opts: { radius: number; vortex: number; nebula: number; zoom: number; litRatio?: number },
): UniverseScene {
  return {
    ...actScene(vm, {
      act: 3,
      camera: { center: CENTRE, zoom: opts.zoom, rotation: 0 },
      nebula: opts.nebula,
      orbits: 1,
      litRatio: opts.litRatio ?? 1,
      focus: { target: 'blackHole' },
    }),
    blackHole: { center: CENTRE, radius: opts.radius },
    vortexSpeed: opts.vortex,
  }
}

/** 3.1: the black hole turns slowly in the back, dim (40%), under the cheese. */
export function whysScene(vm: ViewModel): UniverseScene {
  return blackHoleScene(vm, { radius: 0.32, vortex: 0.4, nebula: 0.4, zoom: 0.9 })
}

/** 3.2: full brightness, the swirl speeds up; the verdicts come out of its edge. */
export function verdictScene(vm: ViewModel): UniverseScene {
  return blackHoleScene(vm, { radius: 0.4, vortex: 2, nebula: 1, zoom: 1 })
}

/** 3.3: the black hole in the middle, taking in the question being typed. */
export function questionScene(vm: ViewModel): UniverseScene {
  return blackHoleScene(vm, { radius: 0.36, vortex: 1.2, nebula: 0.8, zoom: 1 })
}

/**
 * 3.4: the camera pulls back to the home page's far view (storyboard F1), but now the whole
 * galaxy is lit (the home page is dark). The 042° mark rides an orbit.
 */
export function creditsScene(vm: ViewModel): UniverseScene {
  const scene = actScene(vm, {
    act: 3,
    camera: { center: { x: 0, y: 0.55 }, zoom: 0.62, rotation: 0 },
    nebula: 1,
    orbits: 2,
    litRatio: 1,
    focus: { target: 'overview' },
  })
  return {
    ...scene,
    orbits: { count: 2, tilt: 64 },
    blackHole: { center: { x: 0, y: -0.9 }, radius: 0.12 },
    vortexSpeed: 0.6,
    mark042: { orbit: 1, angle: 42 },
  }
}
