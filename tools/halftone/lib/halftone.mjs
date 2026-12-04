// Halftone renderer: scene (vector shapes + density description) → marks → SVG / JSON.
import { digitDots, GLYPHS } from './font.mjs'
import { flatten, inside, nearestEdge, polylineDist } from './geom.mjs'

/** VI palette (RGB version). The only colours an asset may use. */
export const COLORS = {
  navy: '#151f41',
  orbit: '#168bee',
  celestial: '#a3d5ff',
  lavender: '#c5b5ff',
  signal: '#ff82c0',
  cream: '#fff3e3',
}
/** @typedef {keyof typeof COLORS} ColorName */

export const LAYERS = /** @type {const} */ (['bg', 'subject', 'detail', 'glow'])
/** @typedef {typeof LAYERS[number]} Layer */

// Brief §0: thresholds and sizes, in grid units.
export const RING_MAX = 0.3
export const DOT_MAX = 0.75
export const RING_D = 0.35
export const RING_STROKE = 0.08
export const DOT_MIN_D = 0.4
export const DOT_MAX_D = 0.85
export const LEAF_L = 1.1
export const LEAF_W = 0.55
const DOT_STEPS = 6 // dot diameters are quantised into this many sizes
const ANGLE_STEP = 15 // leaf orientation is quantised to 15°
const GLYPH_SCALE = 0.8

/**
 * @typedef {number | ['linear', number, number, number, number, number, number] | ['radial', number, number, number, number, number]} Brightness
 * @typedef {ColorName | [ColorName, number][]} ColorSpec
 * @typedef {{ n: number, cx: number, cy: number, rx: number, ry: number, edge?: boolean }} Hole
 * @typedef {{
 *   layer: Layer, d?: string, line?: { points: number[][], width: number },
 *   color: ColorSpec, b: Brightness, density?: number, noise?: number, angle?: number,
 *   lit?: boolean, glyphs?: { width: number, chars: string, color: ColorName },
 *   holes?: { list: Hole[], openColor: ColorName, rim: number, push: number },
 * }} Shape
 * @typedef {{ text: string, x: number, y: number, pitch: number, color: ColorName, layer?: Layer, size?: number, clear?: number }} Digits
 * @typedef {{ layer: Layer, d: string, color: ColorName, width: number, dash?: number[], opacity?: number }} Vector
 * @typedef {{
 *   name: string, width: number, height: number, cells: number, seed: number,
 *   vignette?: { cx: number, cy: number, r0: number, r1: number },
 *   nebula?: { scale: number, amount: number },
 *   lights?: { cx: number, cy: number, r: number, amount: number }[],
 *   shapes: Shape[], digits?: Digits[], vectors?: Vector[],
 * }} Scene
 * @typedef {{ layer: Layer, kind: 'ring'|'dot'|'leaf'|'glyph', color: ColorName, x: number, y: number,
 *   size: number, angle: number, glyph?: string, hole?: number, state?: 'closed'|'open' }} Mark
 */

/** Deterministic hash → [0, 1). */
function rand(/** @type {number[]} */ ...k) {
  let h = 2166136261
  for (const v of k) {
    h ^= v | 0
    h = Math.imul(h, 16777619)
    h ^= h >>> 13
    h = Math.imul(h, 0x5bd1e995)
    h ^= h >>> 15
  }
  return (h >>> 0) / 4294967296
}

/** Smooth value noise on a lattice of `scale` cells → [0, 1). */
function valueNoise(/** @type {number} */ seed, /** @type {number} */ x, /** @type {number} */ y) {
  const x0 = Math.floor(x),
    y0 = Math.floor(y)
  const fx = x - x0,
    fy = y - y0
  const sx = fx * fx * (3 - 2 * fx),
    sy = fy * fy * (3 - 2 * fy)
  const v = (/** @type {number} */ i, /** @type {number} */ j) => rand(seed, i, j, 7)
  const a = v(x0, y0) + (v(x0 + 1, y0) - v(x0, y0)) * sx
  const b = v(x0, y0 + 1) + (v(x0 + 1, y0 + 1) - v(x0, y0 + 1)) * sx
  return a + (b - a) * sy
}

const clamp = (/** @type {number} */ v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))
const smooth = (/** @type {number} */ e0, /** @type {number} */ e1, /** @type {number} */ x) => {
  const t = clamp((x - e0) / (e1 - e0))
  return t * t * (3 - 2 * t)
}

function evalB(/** @type {Brightness} */ b, /** @type {number} */ x, /** @type {number} */ y) {
  if (typeof b === 'number') return b
  if (b[0] === 'linear') {
    const [, x1, y1, x2, y2, b1, b2] = b
    const dx = x2 - x1,
      dy = y2 - y1
    const u = clamp(((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy))
    return b1 + (b2 - b1) * u
  }
  const [, cx, cy, r, b0, b1] = b
  const u = clamp(Math.hypot(x - cx, y - cy) / r)
  return b0 + (b1 - b0) * u
}

function pickColor(/** @type {ColorSpec} */ c, /** @type {number} */ b) {
  if (typeof c === 'string') return c
  let out = c[0][0]
  for (const [name, at] of c) if (b >= at) out = name
  return out
}

/** Classify a brightness into a mark. Sizes in grid units. */
function markFor(/** @type {number} */ b) {
  if (b < RING_MAX) return { kind: /** @type {const} */ ('ring'), size: RING_D }
  if (b < DOT_MAX) {
    const t = (b - RING_MAX) / (DOT_MAX - RING_MAX)
    const q = Math.round(t * (DOT_STEPS - 1)) / (DOT_STEPS - 1)
    return { kind: /** @type {const} */ ('dot'), size: DOT_MIN_D + q * (DOT_MAX_D - DOT_MIN_D) }
  }
  return { kind: /** @type {const} */ ('leaf'), size: LEAF_L }
}

/**
 * Render a scene to marks (positions in px).
 * @param {Scene} scene
 */
export function render(scene) {
  const s = scene.width / scene.cells
  const rows = Math.round(scene.height / s)
  const shapes = scene.shapes.map((sh) => ({ ...sh, rings: sh.d ? flatten(sh.d) : [] }))
  /** @type {Mark[]} */
  const marks = []

  // Digit boxes clear the grid beneath them so the hidden numbers stay legible.
  const clears = (scene.digits ?? []).map((dg) => {
    const { cols, rows: rr } = digitDots(dg.text)
    const pad = dg.clear ?? dg.pitch
    return [
      dg.x - pad,
      dg.y - pad,
      dg.x + (cols - 1) * dg.pitch + pad,
      dg.y + (rr - 1) * dg.pitch + pad,
    ]
  })

  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < scene.cells; i++) {
      const x = (i + 0.5) * s,
        y = (j + 0.5) * s
      if (clears.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1)) continue
      let k = shapes.length - 1
      for (; k >= 0; k--) {
        const sh = shapes[k]
        if (
          sh.line
            ? polylineDist(sh.line.points, x, y).dist <= sh.line.width / 2
            : inside(sh.rings, x, y)
        )
          break
      }
      if (k < 0) continue
      const sh = shapes[k]
      let b = evalB(sh.b, x, y)
      let keep = sh.density ?? 1
      if (sh.lit !== false)
        for (const l of scene.lights ?? [])
          b += l.amount * (1 - smooth(0, l.r, Math.hypot(x - l.cx, y - l.cy)))
      b += (sh.noise ?? 0.06) * (rand(scene.seed, i, j, 1) * 2 - 1)
      // Low-frequency "nebula" drift, so flat fills break into soft patches like the KV.
      if (scene.nebula && sh.layer !== 'glow') {
        const n = valueNoise(scene.seed, i / scene.nebula.scale, j / scene.nebula.scale)
        b += scene.nebula.amount * (n * 2 - 1)
        keep *= 0.75 + 0.5 * n
      }
      if (scene.vignette) {
        const v = scene.vignette
        const f = smooth(v.r0, v.r1, Math.hypot(x - v.cx, y - v.cy))
        keep *= 1 - f
        b *= 1 - 0.5 * f
      }
      b = clamp(b)
      if (rand(scene.seed, i, j, 2) >= keep) continue

      const edge = sh.line ? polylineDist(sh.line.points, x, y) : nearestEdge(sh.rings, x, y)
      const angle = sh.angle ?? (edge.angle * 180) / Math.PI
      /** @type {Mark} */
      let mark
      if (sh.glyphs && !sh.line && edge.dist < sh.glyphs.width) {
        const chars = sh.glyphs.chars
        const g = chars[Math.floor(rand(scene.seed, i, j, 3) * chars.length)]
        mark = {
          layer: sh.layer,
          kind: 'glyph',
          color: sh.glyphs.color,
          x,
          y,
          size: GLYPH_SCALE,
          angle: 0,
          glyph: g,
        }
      } else {
        const m = markFor(b)
        mark = {
          layer: sh.layer,
          kind: m.kind,
          color: pickColor(sh.color, b),
          x,
          y,
          size: m.size,
          angle,
        }
      }

      if (sh.holes) {
        const h = holeFor(sh.holes, x, y, s)
        if (h) {
          const closed = { ...mark, hole: h.n, state: /** @type {const} */ ('closed') }
          marks.push(closed)
          if (h.inner && h.edge) {
            // A hole that cuts the silhouette opens onto empty space: a clean notch.
          } else if (h.inner) {
            marks.push({
              ...mark,
              kind: 'ring',
              size: RING_D,
              color: sh.holes.openColor,
              hole: h.n,
              state: 'open',
            })
          } else {
            const push = sh.holes.push * s
            marks.push({
              ...mark,
              x: x + h.ux * push,
              y: y + h.uy * push,
              hole: h.n,
              state: 'open',
            })
          }
          continue
        }
      }
      marks.push(mark)
    }
  }

  for (const dg of scene.digits ?? []) {
    const { dots } = digitDots(dg.text)
    for (const [dx, dy] of dots)
      marks.push({
        layer: dg.layer ?? 'detail',
        kind: 'dot',
        color: dg.color,
        x: dg.x + dx * dg.pitch,
        y: dg.y + dy * dg.pitch,
        size: ((dg.size ?? 0.8) * dg.pitch) / s,
        angle: 0,
      })
  }
  return { marks, spacing: s, rows }
}

/** Which hole (1-based) a cell belongs to, and whether it is inside or on the rim. */
function holeFor(
  /** @type {{ list: Hole[], rim: number }} */ holes,
  /** @type {number} */ x,
  /** @type {number} */ y,
  /** @type {number} */ s,
) {
  let best = null
  for (let n = 0; n < holes.list.length; n++) {
    const h = holes.list[n]
    const dx = (x - h.cx) / h.rx,
      dy = (y - h.cy) / h.ry
    const r = Math.hypot(dx, dy)
    const rimR = 1 + (holes.rim * s) / Math.min(h.rx, h.ry)
    if (r <= rimR) {
      const len = Math.hypot(x - h.cx, y - h.cy) || 1
      const cand = {
        n: h.n,
        edge: !!h.edge,
        inner: r <= 1,
        r,
        ux: (x - h.cx) / len,
        uy: (y - h.cy) / len,
      }
      if (!best || (cand.inner && !best.inner) || (cand.inner === best.inner && r < best.r))
        best = cand
    }
  }
  return best
}

// ---------------------------------------------------------------- encoding

const fmt = (/** @type {number} */ n) => {
  const v = Math.round(n * 100) / 100
  return String(v).replace(/^(-?)0\./, '$1.')
}
const pair = (/** @type {number} */ a, /** @type {number} */ b) => {
  const sb = fmt(b)
  return fmt(a) + (sb.startsWith('-') ? '' : ' ') + sb
}

/** Points (grid units) → "M x y m dx dy …", each subpath optionally suffixed. */
function pointPath(/** @type {number[][]} */ pts, suffix = '') {
  pts.sort((p, q) => p[1] - q[1] || p[0] - q[0])
  let out = ''
  let px = 0,
    py = 0
  pts.forEach(([x, y], idx) => {
    out += idx === 0 ? 'M' + pair(x, y) : 'm' + pair(x - px, y - py)
    out += suffix
    px = x
    py = y
  })
  return out
}

/** Leaf outline (grid units), long axis along +x. */
function leafPath() {
  const h = LEAF_L / 2
  const sag = LEAF_W / 2
  const R = (sag * sag + h * h) / (2 * sag)
  return `M${fmt(-h)} 0A${fmt(R)} ${fmt(R)} 0 0 1 ${fmt(h)} 0A${fmt(R)} ${fmt(R)} 0 0 1${fmt(-h)} 0Z`
}

/**
 * Encode marks as one SVG string.
 * @param {Scene} scene
 * @param {ReturnType<typeof render>} r
 */
export function toSVG(scene, r) {
  const s = r.spacing
  const p = 'ht-' + scene.name.replace(/[^a-z0-9]/gi, '') + '-'
  const colorIds = Object.keys(COLORS)
  /** @type {Set<string>} */
  const markers = new Set()
  const defs = /** @type {string[]} */ ([])
  const ensureMarker = (
    /** @type {'ring'|'leaf'} */ kind,
    /** @type {ColorName} */ c,
    /** @type {number} */ a,
  ) => {
    const ci = colorIds.indexOf(c)
    const id = kind === 'ring' ? `${p}r${ci}` : `${p}l${ci}-${a}`
    if (!markers.has(id)) {
      markers.add(id)
      const body =
        kind === 'ring'
          ? `<circle r="${fmt(RING_D / 2)}" fill="none" stroke="${COLORS[c]}" stroke-width="${fmt(RING_STROKE)}"/>`
          : `<path d="${leafPath()}" fill="${COLORS[c]}"/>`
      defs.push(
        `<marker id="${id}" markerUnits="userSpaceOnUse" overflow="visible" orient="${kind === 'ring' ? 0 : a * ANGLE_STEP}">${body}</marker>`,
      )
    }
    return id
  }

  /** Encode a list of marks (px) into path elements (grid units). */
  const encode = (/** @type {Mark[]} */ ms) => {
    /** @type {Map<string, { key: string, pts: number[][], m: Mark }>} */
    const buckets = new Map()
    /** @type {Map<ColorName, Mark[]>} */
    const glyphs = new Map()
    for (const m of ms) {
      if (m.kind === 'glyph') {
        glyphs.set(m.color, [...(glyphs.get(m.color) ?? []), m])
        continue
      }
      const a =
        ((Math.round(m.angle / ANGLE_STEP) % (180 / ANGLE_STEP)) + 180 / ANGLE_STEP) %
        (180 / ANGLE_STEP)
      const key =
        m.kind === 'dot'
          ? `d|${m.color}|${fmt(m.size)}`
          : m.kind === 'ring'
            ? `r|${m.color}`
            : `l|${m.color}|${a}`
      const b = buckets.get(key) ?? { key, pts: [], m: { ...m, angle: a } }
      b.pts.push([m.x / s - 0.5, m.y / s - 0.5])
      buckets.set(key, b)
    }
    let out = ''
    for (const { pts, m } of buckets.values()) {
      if (m.kind === 'dot') {
        out += `<path stroke="${COLORS[m.color]}" stroke-width="${fmt(m.size)}" d="${pointPath(pts, 'h0')}"/>`
      } else {
        const id = ensureMarker(m.kind === 'ring' ? 'ring' : 'leaf', m.color, m.angle)
        out += `<path marker-start="url(#${id})" marker-mid="url(#${id})" marker-end="url(#${id})" d="${pointPath(pts)}"/>`
      }
    }
    for (const [c, gs] of glyphs) {
      let d = ''
      for (const g of gs) {
        const gx = g.x / s - 0.5,
          gy = g.y / s - 0.5
        for (const line of GLYPHS[/** @type {string} */ (g.glyph)])
          d += line
            .map(([u, v], k) => (k ? 'L' : 'M') + pair(gx + u * g.size, gy + v * g.size))
            .join('')
      }
      out += `<path stroke="${COLORS[c]}" stroke-width=".12" stroke-linejoin="round" d="${d}"/>`
    }
    return out
  }

  const grid = `transform="matrix(${fmt(s)} 0 0 ${fmt(s)} ${fmt(s / 2)} ${fmt(s / 2)})" fill="none" stroke-linecap="round"`
  let body = ''
  for (const layer of LAYERS) {
    const lm = r.marks.filter((m) => m.layer === layer)
    const vecs = (scene.vectors ?? []).filter((v) => v.layer === layer)
    if (!lm.length && !vecs.length) continue
    let inner = ''
    for (const v of vecs)
      inner += `<path d="${v.d}" fill="none" stroke="${COLORS[v.color]}" stroke-width="${fmt(v.width)}"${v.dash ? ` stroke-dasharray="${v.dash.join(' ')}"` : ''}${v.opacity !== undefined ? ` opacity="${v.opacity}"` : ''} stroke-linecap="round"/>`
    const plain = lm.filter((m) => !m.hole)
    let holes = ''
    const holeIds = [
      ...new Set(lm.filter((m) => m.hole).map((m) => /** @type {number} */ (m.hole))),
    ].sort((a, b) => a - b)
    for (const n of holeIds) {
      const hm = lm.filter((m) => m.hole === n)
      holes +=
        `<g data-hole="${n}"><g data-hole-state="closed">${encode(hm.filter((m) => m.state === 'closed'))}</g>` +
        `<g data-hole-state="open" opacity="0">${encode(hm.filter((m) => m.state === 'open'))}</g></g>`
    }
    inner += `<g ${grid}>${encode(plain)}${holes}</g>`
    body += `<g data-layer="${layer}">${inner}</g>`
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${scene.width} ${scene.height}" width="${scene.width}" height="${scene.height}" aria-hidden="true" focusable="false" data-illustration="${scene.name}">` +
    `<defs>${defs.join('')}</defs>${body}</svg>\n`
  )
}

/**
 * Point list for canvas drawing (share card). Positions and sizes in px.
 * marks: [layer, kind, color, x, y, size, angle, hole, state]
 *   kind 0 ring · 1 dot · 2 leaf · 3 glyph (angle holds the glyph index)
 *   hole 0 = not a hole; state 0 closed · 1 open
 * @param {Scene} scene
 * @param {ReturnType<typeof render>} r
 */
export function toJSON(scene, r) {
  const colorIds = /** @type {ColorName[]} */ (Object.keys(COLORS))
  const kinds = ['ring', 'dot', 'leaf', 'glyph']
  const glyphChars = Object.keys(GLYPHS)
  const round = (/** @type {number} */ n) => Math.round(n * 10) / 10
  const s = r.spacing
  return {
    version: 1,
    name: scene.name,
    width: scene.width,
    height: scene.height,
    spacing: s,
    layers: LAYERS,
    colors: colorIds.map((c) => COLORS[c]),
    ring: { diameter: round(RING_D * s), stroke: round(RING_STROKE * s) },
    leaf: { length: round(LEAF_L * s), width: round(LEAF_W * s) },
    glyphs: glyphChars.map((g) =>
      GLYPHS[g].map((line) => line.map(([u, v]) => [u * GLYPH_SCALE * s, v * GLYPH_SCALE * s])),
    ),
    glyphStroke: round(0.12 * s),
    holes: Math.max(0, ...r.marks.map((m) => m.hole ?? 0)),
    vectors: (scene.vectors ?? []).map((v) => ({
      layer: LAYERS.indexOf(v.layer),
      d: v.d,
      color: colorIds.indexOf(v.color),
      width: v.width,
      dash: v.dash ?? null,
      opacity: v.opacity ?? 1,
    })),
    marks: r.marks.map((m) => [
      LAYERS.indexOf(m.layer),
      kinds.indexOf(m.kind),
      colorIds.indexOf(m.color),
      round(m.x),
      round(m.y),
      round(m.size * s),
      m.kind === 'glyph'
        ? glyphChars.indexOf(/** @type {string} */ (m.glyph))
        : Math.round(m.angle),
      m.hole ?? 0,
      m.state === 'open' ? 1 : 0,
    ]),
  }
}
