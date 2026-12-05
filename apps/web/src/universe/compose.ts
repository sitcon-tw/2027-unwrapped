// Composition: the bright picture goes where the words aren't. Pure camera maths that place a
// scene's galaxy core at a measured spot on screen (docs/design/legibility.md §Composition).
// Only for overview scenes with no camera roll (every entry-flow scene); story scenes are never
// composed.

import type { UniverseScene } from '@unwrapped/model'

export interface Viewport {
  width: number
  height: number
}

/** An empty horizontal band between content blocks, CSS px from the viewport top. */
export interface Band {
  top: number
  bottom: number
}

/** The content column's horizontal extent, CSS px. */
export interface Column {
  left: number
  right: number
}

export type Composition =
  | { kind: 'gap'; band: Band | null; column: Column | null }
  | { kind: 'calm'; column: Column | null }

/** Height of the galaxy's visible mass in world units (orbits down to the nebula's edge). */
export const GALAXY_EXTENT = 2.3
/** A band shorter than this share of the viewport is no place for the galaxy. */
export const MIN_BAND_SHARE = 0.2
/** Calm steps: the nebulae at this share of their brightness. */
export const CALM_INTENSITY = 0.5
/** Calm steps: the camera this much farther out. */
export const CALM_ZOOM = 0.8
/** The side margin needed (CSS px) before the galaxy moves out to the side on calm steps. */
export const SIDE_MIN = 280

/**
 * The galaxy's visual centre in world units: halfway between the orbit system (around the
 * origin, or the black hole when it has one) and the main nebula.
 */
export function galaxyCore(scene: UniverseScene): { x: number; y: number } {
  const orbit =
    scene.blackHole.radius > 0
      ? scene.blackHole.center
      : (scene.planets[0]?.center ?? { x: 0, y: 0 })
  const neb = scene.nebula[0]?.center ?? orbit
  return { x: (orbit.x + neb.x) / 2, y: (orbit.y + neb.y) / 2 }
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** The camera that puts world point `core` at screen point (sx, sy) (CSS px, y down) at `zoom`. */
export function placeCore(
  scene: UniverseScene,
  core: { x: number; y: number },
  sx: number,
  sy: number,
  zoom: number,
  vp: Viewport,
): UniverseScene {
  const zu = zoom * 0.5 * Math.min(vp.width, vp.height)
  return {
    ...scene,
    camera: {
      center: { x: core.x - (sx - vp.width / 2) / zu, y: core.y + (sy - vp.height / 2) / zu },
      zoom,
      rotation: 0,
    },
  }
}

/** Where (CSS px) the world point lands for a scene's camera (overview, no roll). */
export function screenOf(
  scene: UniverseScene,
  p: { x: number; y: number },
  vp: Viewport,
): { x: number; y: number } {
  const zu = scene.camera.zoom * 0.5 * Math.min(vp.width, vp.height)
  return {
    x: vp.width / 2 + (p.x - scene.camera.center.x) * zu,
    y: vp.height / 2 - (p.y - scene.camera.center.y) * zu,
  }
}

function calm(scene: UniverseScene, column: Column | null, vp: Viewport): UniverseScene {
  const quiet: UniverseScene = {
    ...scene,
    nebula: scene.nebula.map((n) => ({ ...n, intensity: n.intensity * CALM_INTENSITY })),
  }
  const core = galaxyCore(scene)
  const zoom = scene.camera.zoom * CALM_ZOOM
  const side = column ? Math.min(column.left, vp.width - column.right) : 0
  if (column && side >= Math.max(SIDE_MIN, vp.width * 0.22)) {
    // Desktop: out to the side, in the wider margin, a little below the middle.
    // The right margin unless the left one is clearly wider (a scrollbar is not "clearly").
    const right = vp.width - column.right >= column.left - 24
    const sx = right ? column.right + side / 2 : column.left - side / 2
    return placeCore(quiet, core, sx, vp.height * 0.6, zoom, vp)
  }
  // Phone: the core below the bottom edge; only its upper rim shows, behind the action bar.
  const unit = 0.5 * Math.min(vp.width, vp.height)
  return placeCore(quiet, core, vp.width / 2, vp.height + 0.35 * zoom * unit, zoom, vp)
}

/** Compose a flow scene for the page's layout. */
export function composeScene(scene: UniverseScene, c: Composition, vp: Viewport): UniverseScene {
  if (scene.focus && scene.focus.target !== 'overview') return scene
  if (c.kind === 'calm') return calm(scene, c.column, vp)
  const band = c.band
  if (!band || band.bottom - band.top < vp.height * MIN_BAND_SHARE) return calm(scene, c.column, vp)
  const unit = 0.5 * Math.min(vp.width, vp.height)
  const h = band.bottom - band.top
  // As large as fits the band, never closer than the scene asked for.
  const zoom = clamp(h / (GALAXY_EXTENT * unit), 0.3, scene.camera.zoom)
  return placeCore(scene, galaxyCore(scene), vp.width / 2, (band.top + band.bottom) / 2, zoom, vp)
}

/**
 * The largest empty band between content boxes (CSS px, y down), within the viewport.
 * Boxes that overlap vertically form one block; the band is the biggest gap between blocks.
 */
export function largestGap(
  boxes: readonly { top: number; bottom: number }[],
  vp: Viewport,
): Band | null {
  const spans = boxes
    .filter((b) => b.bottom > b.top)
    .map((b) => ({ top: b.top, bottom: b.bottom }))
    .sort((a, b) => a.top - b.top)
  const blocks: Band[] = []
  for (const s of spans) {
    const last = blocks[blocks.length - 1]
    if (last && s.top <= last.bottom) last.bottom = Math.max(last.bottom, s.bottom)
    else blocks.push({ ...s })
  }
  let best: Band | null = null
  for (let i = 1; i < blocks.length; i++) {
    const top = Math.max(0, blocks[i - 1]!.bottom)
    const bottom = Math.min(vp.height, blocks[i]!.top)
    if (bottom - top > (best ? best.bottom - best.top : 0)) best = { top, bottom }
  }
  return best
}
