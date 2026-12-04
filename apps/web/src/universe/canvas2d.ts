import type { Rgb } from './colors'
import type { DimRect } from './gl-core'
import { createLayout, createProjector } from './layout'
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
    if (rr < 1) {
      d *= 0.15
      r *= 0.15
      g *= 0.15
      b *= 0.15
      const z = Math.sqrt(1 - rr * rr)
      const lam = Math.max(0, -0.3 * qx * 0.98 + 0.8 * qy * 0.98 + 0.5 * z * 0.98)
      add((0.04 + 0.7 * lam ** 1.6) * (0.5 + 0.5 * p.halftone), p.color)
    }
    const lit = 0.35 + 0.65 * Math.min(1, Math.max(0, (qy / Math.max(rr, 1e-3)) * 0.8 + 0.4))
    add(Math.exp(-(((rr - 1) / 0.03) ** 2)) * 1.3 * lit, CREAM)
  }
  if (s.blackHole.radius > 0) {
    const rr = Math.hypot(x - s.blackHole.x, (y - s.blackHole.y) / 0.8) / s.blackHole.radius
    add(Math.exp(-(((rr - 1.1) / 0.09) ** 2)) * 1.25, CREAM)
    add(Math.exp(-(((rr - 1.7) / 0.65) ** 2)) * 0.5, s.palette.accent)
    if (rr < 1) d = 0
  }
  const k = d > 1e-4 ? 1 / d : 0
  return { d, col: [r * k, g * k, b * k] }
}

function dimAt(dim: readonly DimRect[], u: number, v: number): number {
  let m = 0
  for (const r of dim) {
    if (u >= r.x && u <= r.x + r.width && v >= r.y && v <= r.y + r.height) {
      m = Math.max(m, r.strength ?? 1)
    }
  }
  return m
}

/** Draw one static frame with Canvas2D. Deterministic for a given state and size. */
export function drawFallback(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  s: FrameState,
  width: number,
  height: number,
  dim: readonly DimRect[] = [],
): void {
  const base = s.palette.base
  ctx.fillStyle = css([base[0] * 0.32, base[1] * 0.32, base[2] * 0.32])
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
      const dens =
        (1 - Math.exp(-1.25 * field.d)) * (1 - 0.85 * dimAt(dim, cx / width, cy / height))
      if (dens < 0.08 || keep > 0.1 + dens * 2) continue
      const shade = 0.55 + 0.6 * Math.min(1, dens)
      const col: Rgb = [field.col[0] * shade, field.col[1] * shade, field.col[2] * shade]
      ctx.beginPath()
      if (dens < 0.28) {
        ctx.strokeStyle = css(col, 0.75)
        ctx.lineWidth = cell * 0.1
        ctx.arc(cx, cy, cell * 0.16, 0, Math.PI * 2)
        ctx.stroke()
      } else {
        ctx.fillStyle = css(dens > 0.85 ? CREAM : col)
        ctx.arc(cx, cy, cell * Math.min(0.4, 0.15 + 0.3 * (dens - 0.28)), 0, Math.PI * 2)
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
