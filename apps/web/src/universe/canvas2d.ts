import type { Rgb } from './colors'
import { createLayout, createProjector } from './layout'
import type { MaskImage, PxRect } from './mask'
import { intersects, ORNAMENT_CLEARANCE } from './ornaments'
import { createRandom, subSeed } from './random'
import type { FrameState } from './state'

/** Low-density fallback for browsers without WebGL2: fewer, coarser cells, no animation. */
export const FALLBACK_CELLS_ACROSS = 34

const CREAM: Rgb = [1, 0.953, 0.89]

function css([r, g, b]: Rgb, a = 1): string {
  const c = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255)
  return `rgb(${c(r)} ${c(g)} ${c(b)} / ${a})`
}

/** Density and colour at a world point; a cheaper copy of the halftone shader's field. */
export function densityAt(s: FrameState, x: number, y: number): { d: number; col: Rgb } {
  let d = 0
  let r = 0
  let g = 0
  let b = 0
  const add = (amount: number, c: Rgb) => {
    d += amount
    r += c[0] * amount
    g += c[1] * amount
    b += c[2] * amount
  }
  for (const n of s.nebulae) {
    if (n.intensity <= 0) continue
    const q = ((x - n.x) ** 2 + (y - n.y) ** 2) / (n.radius * n.radius)
    add(n.intensity * Math.exp(-q), n.color)
  }
  for (const p of s.planets) {
    if (p.radius <= 0) continue
    const qx = (x - p.x) / p.radius
    const qy = (y - p.y) / p.radius
    const rr = Math.hypot(qx, qy)
    const lit = Math.min(1, Math.max(0, (qy / Math.max(rr, 1e-3)) * 0.75 + 0.45))
    if (rr < 1) {
      d *= 0.12
      r *= 0.12
      g *= 0.12
      b *= 0.12
      const z = Math.sqrt(1 - rr * rr)
      const lam = Math.max(0, -0.3 * qx * 0.98 + 0.8 * qy * 0.98 + 0.5 * z * 0.98)
      add((0.08 + 0.7 * lam ** 1.3) * (0.5 + 0.5 * p.halftone) * p.emphasis, p.color)
      add(Math.exp(-(1 - rr) / 0.06) * 2.2 * lit * p.emphasis, CREAM)
    } else {
      add(Math.exp(-(rr - 1) / 0.05) * 0.9 * lit * p.emphasis, p.color)
    }
  }
  if (s.blackHole.radius > 0) {
    const rr = Math.hypot(x - s.blackHole.x, (y - s.blackHole.y) / 0.8) / s.blackHole.radius
    if (rr >= 1) add(Math.exp(-(rr - 1) / 0.14) * 2.6, CREAM)
    add(Math.exp(-(((rr - 1.6) / 0.7) ** 2)) * 0.5, s.palette.accent)
    if (rr < 1) d = 0
  }
  const k = d > 1e-4 ? 1 / d : 0
  return { d, col: [r * k, g * k, b * k] }
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]

/** Density to colour: navy → hue → light hue → Starlight Cream (same ramp as the shader). */
export function ramp(hue: Rgb, d: number, base: Rgb): Rgb {
  const deep: Rgb = [
    hue[0] * 0.45 + base[0] * 0.25,
    hue[1] * 0.45 + base[1] * 0.25,
    hue[2] * 0.45 + base[2] * 0.25,
  ]
  let c = mixRgb(deep, hue, smooth(0.1, 0.5, d))
  c = mixRgb(c, mixRgb(hue, CREAM, 0.5), smooth(0.5, 0.8, d))
  return mixRgb(c, CREAM, smooth(0.8, 0.96, d))
}

/** Quiet amount at a frame fraction (u right, v down): the shader's quietAt(uv, 0.85). */
export function quietAt(mask: MaskImage | undefined, u: number, v: number): number {
  if (!mask) return 0
  const col = Math.min(mask.cols - 1, Math.max(0, Math.floor(u * mask.cols)))
  const row = Math.min(mask.rows - 1, Math.max(0, Math.floor(v * mask.rows)))
  const i = (row * mask.cols + col) * 2
  return Math.max(mask.data[i]! / 255, (0.85 * mask.data[i + 1]!) / 255)
}

export interface FallbackOptions {
  /** The quiet mask (mask.ts). */
  mask?: MaskImage
  /** Boxes the star marks keep out of, in canvas px, y down. */
  keepOut?: readonly PxRect[]
}

/** Draw one static frame with Canvas2D. Deterministic for a given state and size. */
export function drawFallback(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  s: FrameState,
  width: number,
  height: number,
  opts: FallbackOptions = {},
): void {
  const base = s.palette.base
  ctx.fillStyle = css([base[0] * 0.28, base[1] * 0.28, base[2] * 0.28])
  ctx.fillRect(0, 0, width, height)

  const proj = createProjector(s, width, height)
  const cell = Math.min(width, height) / FALLBACK_CELLS_ACROSS
  const cos = Math.cos(s.camera.rotation)
  const sin = Math.sin(s.camera.rotation)
  const rand = createRandom(subSeed(s.seed, 9))
  for (let cy = cell / 2; cy < height; cy += cell) {
    for (let cx = cell / 2; cx < width; cx += cell) {
      const keep = rand()
      // Canvas y grows downwards; world y grows upwards.
      const vx = (cx - width / 2) / proj.unit
      const vy = (height / 2 - cy) / proj.unit
      const wx = (cos * vx - sin * vy) / s.camera.zoom + s.camera.x
      const wy = (sin * vx + cos * vy) / s.camera.zoom + s.camera.y
      const field = densityAt(s, wx, wy)
      const dens = (1 - Math.exp(-1.1 * field.d)) * (1 - quietAt(opts.mask, cx / width, cy / height))
      if (dens < 0.1 || keep > 0.15 + dens * 3) continue
      const col = ramp(field.col, dens, base)
      ctx.beginPath()
      if (dens < 0.45) {
        const k = (dens - 0.1) / 0.35
        ctx.strokeStyle = css(col)
        ctx.lineWidth = cell * (0.09 + 0.04 * k)
        ctx.arc(cx, cy, cell * (0.17 + 0.1 * k), 0, Math.PI * 2)
        ctx.stroke()
      } else {
        ctx.fillStyle = css(col)
        ctx.arc(cx, cy, cell * Math.min(0.42, 0.22 + 0.4 * (dens - 0.45)), 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }

  // Star marks only; the fallback skips particles and orbits to stay light.
  const layout = createLayout(s.seed)
  ctx.strokeStyle = css(CREAM, 0.6)
  ctx.lineWidth = Math.max(1, proj.unit / 195)
  for (const st of layout.stars) {
    const [x, gy] = proj.toPx(st.x, st.y, 0.45)
    const y = height - gy
    const size = (st.size * proj.unit) / 195
    const reach = size + ORNAMENT_CLEARANCE * 2
    const box = { x: x - reach, y: y - reach, width: 2 * reach, height: 2 * reach }
    if (opts.keepOut?.some((k) => intersects(box, k))) continue
    if (quietAt(opts.mask, x / width, y / height) > 0.05) continue
    ctx.beginPath()
    if (st.kind === 'plus') {
      ctx.moveTo(x - size, y)
      ctx.lineTo(x + size, y)
      ctx.moveTo(x, y - size)
      ctx.lineTo(x, y + size)
    } else if (st.kind === 'ring') {
      ctx.arc(x, y, size, 0, Math.PI * 2)
    }
    ctx.stroke()
  }
}
