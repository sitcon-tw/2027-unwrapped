import { CARD_PIXELS, type CardSize, type UniverseScene } from '@unwrapped/model'

import { createProjector, markPoint } from '@/universe/layout'
import { resolveScene } from '@/universe/state'

// Every card hides a "042°" (storyboard §E-4). The universe draws it on an orbit
// whose roll depends on the seed, so for some people it would fall outside the
// card or under the footer. Here the mark's orbit and angle are chosen so it
// lands inside the frame, on the right (text is left-aligned), clear of the
// brand row and the footer. Same projection as the renderer.

/** Where the 042° mark of `scene` lands in a `width`×`height` frame, top-down px. */
export function markIn(scene: UniverseScene, width: number, height: number): [number, number] {
  const state = resolveScene(scene)
  const [wx, wy] = markPoint(state)
  const [px, py] = createProjector(state, width, height).toPx(wx, wy)
  // The projector's y runs bottom-up (gl_FragCoord).
  return [px, height - py]
}

/** How far (px) a point lies outside the preferred zone; 0 inside it. */
function outside(size: CardSize, [x, y]: [number, number]): number {
  const { width } = CARD_PIXELS[size]
  const left = width * 0.6
  const right = width - 90
  const top = size === '9x16' ? 290 : 150
  const bottom = size === '9x16' ? 1460 : 1150
  const dx = Math.max(0, left - x, x - right)
  const dy = Math.max(0, top - y, y - bottom)
  return Math.hypot(dx, dy)
}

const ANGLES = Array.from({ length: 24 }, (_, k) => (42 + k * 15) % 360)

/** The scene with its 042° mark moved somewhere visible on this card size (if any spot is). */
export function placeMark(scene: UniverseScene, size: CardSize): UniverseScene {
  const { width, height } = CARD_PIXELS[size]
  const orbits = Math.max(1, scene.orbits.count)
  const preferred = Math.min(scene.mark042.orbit, orbits - 1)
  const order = [
    preferred,
    ...Array.from({ length: orbits }, (_, i) => i).filter((i) => i !== preferred),
  ]
  // First spot inside the zone; else the one nearest to it.
  let best = scene
  let bestScore = Infinity
  for (const orbit of order)
    for (const angle of [scene.mark042.angle, ...ANGLES]) {
      const next = { ...scene, mark042: { orbit, angle } }
      const score = outside(size, markIn(next, width, height))
      if (score === 0) return next
      if (score < bestScore) {
        best = next
        bestScore = score
      }
    }
  return best
}
