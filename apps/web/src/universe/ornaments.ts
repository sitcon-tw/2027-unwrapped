// Ornaments (constellation `+` and `○`, star-map lines, the 042° label) stay out of the
// content: any that would touch the content column or a quiet rect is faded out. On a phone
// the column is nearly the whole width, so only marks that fit in the side margins survive.

import type { PxRect } from './mask'

/** Extra clearance kept between an ornament and the content (CSS px). */
export const ORNAMENT_CLEARANCE = 8
/** How long an ornament takes to fade when it starts or stops colliding (ms). */
export const ORNAMENT_FADE_MS = 250

/** An axis-aligned box in drawing-buffer px, y down (CSS orientation, device scale). */
export type Box = PxRect

export function intersects(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

/** Segment a→b against a box (Liang–Barsky clip). */
export function segmentHitsBox(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  box: Box,
): boolean {
  let t0 = 0
  let t1 = 1
  const dx = bx - ax
  const dy = by - ay
  const edges: [number, number][] = [
    [-dx, ax - box.x],
    [dx, box.x + box.width - ax],
    [-dy, ay - box.y],
    [dy, box.y + box.height - ay],
  ]
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return false
      continue
    }
    const t = q / p
    if (p < 0) {
      if (t > t1) return false
      if (t > t0) t0 = t
    } else {
      if (t < t0) return false
      if (t < t1) t1 = t
    }
  }
  return t0 <= t1
}

export interface OrnamentGeometry {
  /** Star centre and reach (radius) in drawing-buffer px, y down. */
  stars: { x: number; y: number; reach: number }[]
  /** Star-map lines as pairs of star indices. */
  lines: [number, number][]
  /** The 042° label box and its tick, y down; null when the mark is off. */
  label: Box | null
}

export interface OrnamentTargets {
  stars: number[]
  lines: number[]
  label: number
}

/** 1 where an ornament is clear of every keep-out box, else 0. */
export function ornamentTargets(geo: OrnamentGeometry, keepOut: readonly Box[]): OrnamentTargets {
  const stars = geo.stars.map((s) => {
    const box = { x: s.x - s.reach, y: s.y - s.reach, width: 2 * s.reach, height: 2 * s.reach }
    return keepOut.some((k) => intersects(box, k)) ? 0 : 1
  })
  const lines = geo.lines.map(([a, b]) => {
    const sa = geo.stars[a]
    const sb = geo.stars[b]
    if (!sa || !sb || stars[a] === 0 || stars[b] === 0) return 0
    return keepOut.some((k) => segmentHitsBox(sa.x, sa.y, sb.x, sb.y, k)) ? 0 : 1
  })
  const label = geo.label && keepOut.some((k) => intersects(geo.label!, k)) ? 0 : 1
  return { stars, lines, label }
}

/** Smooths ornament visibility over ORNAMENT_FADE_MS so nothing pops. */
export class OrnamentGate {
  private values: number[] | null = null

  /** dtMs = Infinity (or a first call) snaps to the targets. */
  step(t: OrnamentTargets, dtMs: number): OrnamentTargets {
    const flat = [...t.stars, ...t.lines, t.label]
    if (!this.values || this.values.length !== flat.length || !Number.isFinite(dtMs)) {
      this.values = flat
    } else {
      const k = Math.max(0, dtMs) / ORNAMENT_FADE_MS
      this.values = this.values.map((v, i) => {
        const target = flat[i]!
        return v < target ? Math.min(target, v + k) : Math.max(target, v - k)
      })
    }
    const v = this.values
    return {
      stars: v.slice(0, t.stars.length),
      lines: v.slice(t.stars.length, t.stars.length + t.lines.length),
      label: v[v.length - 1]!,
    }
  }
}
