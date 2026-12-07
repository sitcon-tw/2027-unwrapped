// The quiet mask: where the universe falls silent so text on top stays readable
// (PLAN-impl §2.3: the picture under text dims itself, so no boxes are drawn on top).
//
// One small two-channel texture, about one texel per 4 CSS px, sampled by every pass:
// - R, the legibility channel: rects of the DOM's text and controls (data-legible, FlowFrame),
//   padded by MASK_PAD and feathered over MASK_FEATHER. Under R = 1 the halftone, glow, orbits,
//   ornaments and particles are gone; the page reads on the universe's quiet floor (`ink`).
// - G, the story channel: setDimRects() frame fractions with their strengths, rasterized with
//   the exact falloff the old four-rect uniform used, so stories look as before.
// The texture is rebuilt only when its inputs change (MaskSource), never per frame.

import type { DimRect } from './gl-core'

/** A box in CSS px, origin top-left (viewport coordinates). */
export interface PxRect {
  x: number
  y: number
  width: number
  height: number
}

/** A quiet zone: a box in CSS px and how quiet it is, 0..1. */
export interface QuietRect extends PxRect {
  strength: number
}

/** Kept clear around every quiet rect, at full strength (CSS px). */
export const MASK_PAD = 12
/**
 * Soft edge beyond the padding, falling to nothing (CSS px; the bar is ≥ 16). Wide, so the
 * halftone thins out towards a word over several cells, the way the key visual's clouds fade,
 * instead of ending at a box.
 */
export const MASK_FEATHER = 44
/** CSS px per mask texel (1/8 of the device pixels at DPR 2). */
export const MASK_TEXEL = 4
/** Rects closer than this (after padding) may merge into one. */
export const MERGE_GAP = 8
/** The old uniform dim's edge: ± this fraction of the frame around each side. */
export const DIM_FEATHER = 0.035

export function padRect(r: PxRect, pad: number): PxRect {
  return { x: r.x - pad, y: r.y - pad, width: r.width + 2 * pad, height: r.height + 2 * pad }
}

function area(r: PxRect): number {
  return Math.max(0, r.width) * Math.max(0, r.height)
}

function union(a: PxRect, b: PxRect): PxRect {
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  }
}

function overlap(a: PxRect, b: PxRect): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  return w > 0 && h > 0 ? w * h : 0
}

/** Distance between two boxes along each axis (0 when they overlap on that axis). */
function gapBetween(a: PxRect, b: PxRect): number {
  const dx = Math.max(0, Math.max(a.x, b.x) - Math.min(a.x + a.width, b.x + b.width))
  const dy = Math.max(0, Math.max(a.y, b.y) - Math.min(a.y + a.height, b.y + b.height))
  return Math.max(dx, dy)
}

/**
 * Fewer, larger rects with the same mask: two rects of the same strength merge when they lie
 * within `gap` of each other and their bounding box adds little area (so an L-shape never turns
 * into a square). Only an optimization: the rasterizer max-combines anyway.
 */
export function mergeQuietRects(rects: readonly QuietRect[], gap = MERGE_GAP): QuietRect[] {
  const out = rects
    .filter((r) => r.width > 0 && r.height > 0 && r.strength > 0)
    .map((r) => ({ ...r }))
  let merged = true
  while (merged) {
    merged = false
    for (let i = 0; i < out.length && !merged; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const a = out[i]!
        const b = out[j]!
        if (Math.abs(a.strength - b.strength) > 1e-3) continue
        if (gapBetween(a, b) > gap) continue
        const u = union(a, b)
        const covered = area(a) + area(b) - overlap(a, b)
        if (area(u) > covered * 1.2 + gap * Math.max(u.width, u.height)) continue
        out[i] = { ...u, strength: a.strength }
        out.splice(j, 1)
        merged = true
        break
      }
    }
  }
  return out
}

export interface MaskInput {
  /** Frame size in CSS px. */
  width: number
  height: number
  quiet: readonly QuietRect[]
  dim: readonly DimRect[]
}

export interface MaskImage {
  /** RG8, rows top-down: R = legibility, G = story dim. */
  data: Uint8Array
  cols: number
  rows: number
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** The old shader's dimMask for one rect at a frame fraction (u right, v down). */
export function legacyDim(r: DimRect, u: number, v: number): number {
  const f = DIM_FEATHER
  const ax = smoothstep(r.x - f, r.x + f, u)
  const ay = smoothstep(r.y - f, r.y + f, v)
  const bx = 1 - smoothstep(r.x + r.width - f, r.x + r.width + f, u)
  const by = 1 - smoothstep(r.y + r.height - f, r.y + r.height + f, v)
  return ax * ay * bx * by * Math.min(1, Math.max(0, r.strength ?? 1))
}

export function maskSize(width: number, height: number): { cols: number; rows: number } {
  return {
    cols: Math.max(1, Math.ceil(width / MASK_TEXEL)),
    rows: Math.max(1, Math.ceil(height / MASK_TEXEL)),
  }
}

/**
 * Rasterize the mask. Each texel stores the value at its centre; the GPU's linear filter
 * interpolates between them. Each rect only visits the texels its feathered box covers.
 */
export function rasterizeMask(input: MaskInput): MaskImage {
  const { cols, rows } = maskSize(input.width, input.height)
  const data = new Uint8Array(cols * rows * 2)
  const sx = input.width / cols
  const sy = input.height / rows

  for (const raw of mergeQuietRects(input.quiet)) {
    const r = padRect(raw, MASK_PAD)
    const s = Math.min(1, Math.max(0, raw.strength))
    const c0 = Math.max(0, Math.floor((r.x - MASK_FEATHER) / sx))
    const c1 = Math.min(cols - 1, Math.ceil((r.x + r.width + MASK_FEATHER) / sx))
    const r0 = Math.max(0, Math.floor((r.y - MASK_FEATHER) / sy))
    const r1 = Math.min(rows - 1, Math.ceil((r.y + r.height + MASK_FEATHER) / sy))
    // Wholly off the frame (a slide scrolled aside, text leaving the screen): nothing to clear.
    if (c1 < c0 || r1 < r0) continue
    const cx = r.x + r.width / 2
    const cy = r.y + r.height / 2
    // Per column, once per rect: how far the texel centre lies outside the padded box (0 inside).
    const outsideX = new Float64Array(c1 - c0 + 1)
    for (let col = c0; col <= c1; col++)
      outsideX[col - c0] = Math.max(Math.abs((col + 0.5) * sx - cx) - r.width / 2, 0)
    for (let row = r0; row <= r1; row++) {
      const outsideY = Math.max(Math.abs((row + 0.5) * sy - cy) - r.height / 2, 0)
      for (let col = c0; col <= c1; col++) {
        const ox = outsideX[col - c0]!
        // Distance to the padded box; hypot(a, 0) is a, and past the feather the mask is 0.
        // (Math.hypot per texel was most of the mask's cost: P3, it ran every frame a zone faded.)
        const d =
          ox === 0 ? outsideY : outsideY === 0 ? ox : Math.sqrt(ox * ox + outsideY * outsideY)
        if (d >= MASK_FEATHER) continue
        const t = d / MASK_FEATHER
        const b = Math.round(s * (1 - t * t * (3 - 2 * t)) * 255)
        const i = (row * cols + col) * 2
        if (b > data[i]!) data[i] = b
      }
    }
  }

  for (const r of input.dim) {
    const strength = Math.min(1, Math.max(0, r.strength ?? 1))
    if (strength <= 0) continue
    const f = DIM_FEATHER
    const c0 = Math.max(0, Math.floor(((r.x - f) * input.width) / sx))
    const c1 = Math.min(cols - 1, Math.ceil(((r.x + r.width + f) * input.width) / sx))
    const r0 = Math.max(0, Math.floor(((r.y - f) * input.height) / sy))
    const r1 = Math.min(rows - 1, Math.ceil(((r.y + r.height + f) * input.height) / sy))
    for (let row = r0; row <= r1; row++) {
      const v = ((row + 0.5) * sy) / input.height
      for (let col = c0; col <= c1; col++) {
        const u = ((col + 0.5) * sx) / input.width
        const b = Math.round(legacyDim(r, u, v) * 255)
        const i = (row * cols + col) * 2 + 1
        if (b > data[i]!) data[i] = b
      }
    }
  }
  return { data, cols, rows }
}

/** Identity of a mask input, to the texel: equal keys give equal textures. */
export function maskKey(input: MaskInput): string {
  const q = (n: number) => Math.round(n / (MASK_TEXEL / 2))
  const quiet = input.quiet
    .filter((r) => r.strength > 0 && r.width > 0 && r.height > 0)
    .map((r) => `${q(r.x)},${q(r.y)},${q(r.width)},${q(r.height)},${Math.round(r.strength * 64)}`)
    .sort()
    .join(';')
  const dim = input.dim
    .map(
      (r) =>
        `${r.x.toFixed(4)},${r.y.toFixed(4)},${r.width.toFixed(4)},${r.height.toFixed(4)},${(r.strength ?? 1).toFixed(3)}`,
    )
    .join(';')
  return `${Math.round(input.width)}x${Math.round(input.height)}|${quiet}|${dim}`
}

/**
 * Holds the current mask image and rebuilds it only when its inputs change. `version` goes up
 * by one per rebuild; the GPU side uploads when it sees a version it has not uploaded.
 */
export class MaskSource {
  private key = ''
  version = 0
  image: MaskImage = { data: new Uint8Array(2), cols: 1, rows: 1 }

  /** Returns true when the image was rebuilt. */
  update(input: MaskInput): boolean {
    const key = maskKey(input)
    if (key === this.key) return false
    this.key = key
    this.image = rasterizeMask(input)
    this.version += 1
    return true
  }

  /** True when no texel is quiet (lets callers skip work). */
  get empty(): boolean {
    return this.key === '' || /^\d+x\d+\|\|$/.test(this.key)
  }
}

/** One entry of the registry: a stable key (the element) and its box. */
export interface QuietTarget {
  key: object
  rect: PxRect
  strength: number
}

/** Fade in when a rect appears (ms); content enters slower than this, so the zone leads. */
export const QUIET_IN_MS = 250
/** Fade out when it leaves (exit is faster than enter, motion grammar). */
export const QUIET_OUT_MS = 200

interface Fading {
  rect: PxRect
  strength: number
  alpha: number
  target: number
}

/**
 * Quiet zones follow page enter and exit: a zone fades in over QUIET_IN_MS when its element
 * appears and out over QUIET_OUT_MS after it leaves, at its last place. Boxes follow their
 * elements at once (scrolling never lags).
 */
export class QuietTween {
  private readonly entries = new Map<object, Fading>()

  /** Returns true when an element appeared or left (not when one only moved). */
  set(targets: readonly QuietTarget[]): boolean {
    const seen = new Set<object>()
    let changed = false
    for (const t of targets) {
      seen.add(t.key)
      const e = this.entries.get(t.key)
      if (e) {
        e.rect = t.rect
        e.strength = t.strength
        e.target = 1
      } else {
        this.entries.set(t.key, { rect: t.rect, strength: t.strength, alpha: 0, target: 1 })
        changed = true
      }
    }
    for (const [key, e] of this.entries) {
      if (!seen.has(key) && e.target !== 0) {
        e.target = 0
        changed = true
      }
    }
    return changed
  }

  /** Advance by `dtMs`; Infinity snaps to the targets (stills, reduced motion). */
  step(dtMs: number): void {
    for (const [key, e] of this.entries) {
      if (e.alpha < e.target) e.alpha = Math.min(e.target, e.alpha + dtMs / QUIET_IN_MS)
      else if (e.alpha > e.target) e.alpha = Math.max(e.target, e.alpha - dtMs / QUIET_OUT_MS)
      if (e.alpha <= 0 && e.target <= 0) this.entries.delete(key)
    }
  }

  get animating(): boolean {
    for (const e of this.entries.values()) if (e.alpha !== e.target) return true
    return false
  }

  rects(): QuietRect[] {
    const out: QuietRect[] = []
    for (const e of this.entries.values()) {
      // Ease the fade so the zone settles softly.
      const a = e.alpha * e.alpha * (3 - 2 * e.alpha)
      if (a > 0) out.push({ ...e.rect, strength: e.strength * a })
    }
    return out
  }
}
