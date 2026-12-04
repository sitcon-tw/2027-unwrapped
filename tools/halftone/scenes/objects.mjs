// Brief §2–§5: cheese (1080×880, grid /72), badges and stamps (480×480, grid /40).
import { ellipse, inside, flatten, poly } from '../lib/geom.mjs'

/** @typedef {import('../lib/halftone.mjs').Scene} Scene */
/** @typedef {import('../lib/halftone.mjs').Shape} Shape */
/** @typedef {import('../lib/halftone.mjs').Hole} Hole */

/** Seeded PRNG (mulberry32). */
function prng(/** @type {number} */ seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const f1 = (/** @type {number} */ n) => Math.round(n * 10) / 10

/** Sample points along a parametric curve → polyline. */
function curve(/** @type {(t: number) => number[]} */ fn, n = 240) {
  return Array.from({ length: n + 1 }, (_, k) => fn((k / n) * Math.PI * 2).map(f1))
}
const toPath = (/** @type {number[][]} */ pts, closed = true) =>
  'M' + pts.map(([x, y]) => `${x} ${y}`).join('L') + (closed ? 'Z' : '')

/** Self-intersections of a polyline (used to find where an orbit crosses itself). */
function crossings(/** @type {number[][]} */ pts) {
  /** @type {number[][]} */
  const out = []
  for (let i = 0; i < pts.length - 1; i++)
    for (let j = i + 2; j < pts.length - 1; j++) {
      if (i === 0 && j === pts.length - 2) continue
      const [ax, ay] = pts[i],
        [bx, by] = pts[i + 1],
        [cx, cy] = pts[j],
        [dx, dy] = pts[j + 1]
      const den = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx)
      if (!den) continue
      const u = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / den
      const v = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / den
      if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
        const p = [ax + u * (bx - ax), ay + u * (by - ay)]
        if (!out.some(([x, y]) => Math.hypot(x - p[0], y - p[1]) < 10)) out.push(p)
      }
    }
  return out
}

// ------------------------------------------------------------------ cheese

/**
 * Cheese wedge, 3/4 view from above, tip to the right, high in the frame.
 * a: back corner, b: front corner (rind runs a→b as an arc), t: tip; *b = bottom.
 */
const H = 190
const C = { a: [250, 100], b: [330, 410], t: [930, 330] }
const RIND_CTRL = [140, 290] // quadratic control: the rind bulges out to the lower left
// The side face tapers toward the tip, so the wedge reads as a wedge, not a block.
const down = (/** @type {number[]} */ p) => [p[0], p[1] + (p === C.t ? H * 0.45 : H)]
const P = (/** @type {number[]} */ p) => `${p[0]} ${p[1]}`
/** Triangular top face. */
const TOP = `M${P(C.a)}Q${P(RIND_CTRL)} ${P(C.b)}L${P(C.t)}Z`
/** Front cut face, running from the rind to the tip. */
const FRONT = poly([C.b, C.t, down(C.t), down(C.b)])
/** Curved rind on the wide end. */
const RIND = `M${P(C.a)}Q${P(RIND_CTRL)} ${P(C.b)}L${P(down(C.b))}Q${P(down(RIND_CTRL))} ${P(down(C.a))}Z`
/** Outline of the whole wedge. */
const SILHOUETTE = `M${P(C.a)}L${P(C.t)}L${P(down(C.t))}L${P(down(C.b))}Q${P(down(RIND_CTRL))} ${P(down(C.a))}Z`

/**
 * 42 hole positions: rejection-sampled, non-overlapping, sorted largest first
 * (hole 1 is the biggest, brief §2). A hole takes the foreshortening of the face its
 * centre is on. Holes may run past the wedge's outline: those are flagged `edge`
 * and open as clean round notches in the silhouette.
 */
function cheeseHoles() {
  const rand = prng(42)
  const faces = {
    top: { rings: flatten(TOP), sx: 1.15, sy: 0.55 },
    front: { rings: flatten(FRONT), sx: 0.95, sy: 1 },
    rind: { rings: flatten(RIND), sx: 0.6, sy: 0.9 },
  }
  const sil = flatten(SILHOUETTE)
  const xs = sil[0].map((p) => p[0]),
    ys = sil[0].map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  /** @type {Hole[]} */
  const holes = []
  const gap = 15
  // Perimeter sampler: every fourth hole is centred on the outline so it bites the edge.
  const edges = sil[0].map((p, i) => [p, sil[0][(i + 1) % sil[0].length]])
  const lens = edges.map(([p, q]) => Math.hypot(q[0] - p[0], q[1] - p[1]))
  const total = lens.reduce((a, b) => a + b, 0)
  const onOutline = () => {
    let t = rand() * total
    let i = 0
    while (t > lens[i]) t -= lens[i++]
    const [p, q] = edges[i]
    const u = t / lens[i]
    return [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]
  }
  const ring16 = (
    /** @type {number} */ cx,
    /** @type {number} */ cy,
    /** @type {number} */ rx,
    /** @type {number} */ ry,
  ) =>
    Array.from({ length: 16 }, (_, q) => {
      const a = (q / 16) * Math.PI * 2
      return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]
    })
  // Radii fall geometrically from 40 to 9 px; each is placed in turn (largest first)
  // and shrinks a little whenever it cannot find room.
  for (let k = 0; k < 42; k++) {
    let r = 34 * (8 / 34) ** (k / 41)
    let placed = false
    for (let attempt = 0; !placed && attempt < 6000; attempt++) {
      if (attempt % 500 === 499) r *= 0.92
      const wantEdge = k % 4 === 1 && attempt < 5500
      let [cx, cy] = wantEdge ? onOutline() : [x0 + rand() * (x1 - x0), y0 + rand() * (y1 - y0)]
      if (wantEdge) {
        // Nudge inward so roughly a third of the hole hangs past the edge.
        const toward = [(x0 + x1) / 2 - cx, (y0 + y1) / 2 - cy]
        const len = Math.hypot(toward[0], toward[1]) || 1
        cx += (toward[0] / len) * r * 0.45
        cy += (toward[1] / len) * r * 0.45
      }
      const key = /** @type {const} */ (['top', 'front', 'rind']).find((f) =>
        inside(faces[f].rings, cx, cy),
      )
      if (!key) continue
      const rx = r * faces[key].sx,
        ry = Math.max(7, r * faces[key].sy)
      // At most ~45 % of a hole may hang past the outline, so it still reads as a hole.
      const pts = ring16(cx, cy, rx * 0.35, ry * 0.35)
      if (!pts.every(([x, y]) => inside(sil, x, y))) continue
      const edge = !ring16(cx, cy, rx, ry).every(([x, y]) => inside(sil, x, y))
      if (wantEdge && !edge) continue
      const d = (/** @type {Hole} */ h) =>
        Math.hypot(h.cx - cx, h.cy - cy) - Math.max(h.rx, h.ry) - Math.max(rx, ry)
      if (holes.some((h) => d(h) < gap * 1.2)) continue
      holes.push({ n: 0, cx: f1(cx), cy: f1(cy), rx: f1(rx), ry: f1(ry), edge })
      placed = true
    }
  }
  if (holes.length < 42) throw new Error(`cheese: placed only ${holes.length} holes`)
  holes.sort((a, b) => b.rx * b.ry - a.rx * a.ry).forEach((h, k) => (h.n = k + 1))
  return holes
}

const HOLES = cheeseHoles()
const HOLE_SPEC = {
  list: HOLES,
  openColor: /** @type {const} */ ('lavender'),
  rim: 1.0,
  push: 0.4,
}

/** @type {Scene} */
const cheese = {
  name: 'cheese',
  width: 1080,
  height: 880,
  cells: 72,
  seed: 31,
  shapes: [
    // Rind: Signal Pink dots darkening into rings toward the base.
    {
      layer: 'subject',
      d: RIND,
      color: 'signal',
      b: ['linear', 0, 150, 0, 560, 0.5, 0.3],
      noise: 0.05,
      holes: HOLE_SPEC,
    },
    // Front cut face: medium Cosmic Lavender dots, brighter toward the tip.
    {
      layer: 'subject',
      d: FRONT,
      color: 'lavender',
      b: ['linear', 0, 380, 0, 560, 0.62, 0.36],
      noise: 0.06,
      holes: HOLE_SPEC,
    },
    // Triangular top: leaves, Starlight Cream along the front edge.
    {
      layer: 'subject',
      d: TOP,
      color: [
        ['signal', 0],
        ['cream', 0.93],
      ],
      b: ['linear', 560, 190, 600, 380, 0.8, 1],
      noise: 0.06,
      angle: 5,
      holes: HOLE_SPEC,
    },
  ],
}

// ------------------------------------------------------------------ badges

const BADGE = { width: 480, height: 480, cells: 40 }
const R = 200

/** Shared frame: a field of rings and a dashed outer orbit (same dash as CONCEPT). */
function frame(/** @type {import('../lib/halftone.mjs').ColorName} */ c) {
  return {
    shape: /** @type {Shape} */ ({
      layer: 'bg',
      d: ellipse(240, 240, R),
      color: c,
      b: 0.14,
      density: 0.55,
      noise: 0.05,
      lit: false,
    }),
    vector: /** @type {import('../lib/halftone.mjs').Vector} */ ({
      layer: 'bg',
      d: ellipse(240, 240, 222),
      color: c,
      width: 2,
      dash: [6, 9],
    }),
  }
}

/** Halftone planet: radial falloff from an upper-left highlight. */
function planet(
  /** @type {number} */ cx,
  /** @type {number} */ cy,
  /** @type {number} */ r,
  bright = 1,
  dim = 0.45,
) {
  return /** @type {Shape} */ ({
    layer: 'subject',
    d: ellipse(cx, cy, r),
    color: [
      ['orbit', 0],
      ['celestial', 0.5],
      ['cream', 0.95],
    ],
    b: ['radial', cx - r * 0.35, cy - r * 0.35, r * 1.6, bright, dim],
    noise: 0.06,
  })
}

/** @type {Scene} */
const babelFish = (() => {
  const f = frame('celestial')
  const body = 'M100 240C140 160 280 150 336 236C282 322 140 318 100 240Z'
  const tail = 'M326 238L398 176L380 240L398 304Z'
  return {
    ...BADGE,
    name: 'badge-babel-fish',
    seed: 71,
    shapes: [
      f.shape,
      {
        layer: 'subject',
        d: body + tail,
        color: [
          ['orbit', 0],
          ['celestial', 0.5],
        ],
        b: ['radial', 180, 220, 240, 1, 0.4],
        noise: 0.06,
        angle: 0,
        glyphs: { width: 9, chars: '<>{}/\\=+-*01', color: 'celestial' },
      },
      { layer: 'detail', d: 'M228 190C240 150 262 148 270 196Z', color: 'orbit', b: 0.5 },
      { layer: 'glow', d: ellipse(150, 234, 11), color: 'cream', b: 1, lit: false },
    ],
    vectors: [f.vector],
  }
})()

/** @returns {Scene} */
function relation(
  /** @type {string} */ name,
  /** @type {number} */ seed,
  /** @type {Partial<Scene>} */ rest,
) {
  const f = frame('orbit')
  return {
    ...BADGE,
    name: `badge-relation-${name}`,
    seed,
    ...rest,
    shapes: [f.shape, ...(rest.shapes ?? [])],
    vectors: [f.vector, ...(rest.vectors ?? [])],
  }
}

const lemniscate = curve((t) => {
  const d = 1 + Math.sin(t) ** 2
  return [240 + (150 * Math.cos(t)) / d, 240 + (150 * Math.sin(t) * Math.cos(t)) / d]
})
const trefoil = curve((t) => [
  240 + 48 * (Math.sin(t) + 2 * Math.sin(2 * t)),
  250 + 48 * (Math.cos(t) - 2 * Math.cos(2 * t)),
])
const knots = crossings(trefoil)

const relations = [
  relation('single', 81, {
    shapes: [
      planet(240, 240, 58),
      ...[
        [110, 150],
        [365, 130],
        [390, 300],
        [130, 350],
        [260, 390],
        [300, 95],
      ].map(([x, y]) => ({
        layer: /** @type {const} */ ('detail'),
        d: ellipse(x, y, 9),
        color: /** @type {const} */ ('celestial'),
        b: 0.5,
        noise: 0,
      })),
    ],
  }),
  relation('steady', 82, {
    shapes: [planet(240, 240, 82)],
    vectors: [
      { layer: 'detail', d: ellipse(240, 240, 168, 58, -18), color: 'celestial', width: 3 },
    ],
  }),
  relation('triangle', 83, {
    lights: [{ cx: 240, cy: 240, r: 60, amount: 0.6 }],
    shapes: [
      {
        layer: 'detail',
        line: { points: lemniscate, width: 14 },
        color: [
          ['orbit', 0],
          ['celestial', 0.5],
          ['cream', 0.9],
        ],
        b: 0.42,
        noise: 0.04,
      },
      planet(130, 205, 34),
      planet(350, 275, 34),
    ],
    vectors: [
      { layer: 'detail', d: toPath(lemniscate), color: 'celestial', width: 1.5, opacity: 0.6 },
    ],
  }),
  relation('long-distance', 84, {
    shapes: [planet(100, 240, 46), planet(380, 240, 46)],
    vectors: [
      {
        layer: 'detail',
        d: 'M156 240H324',
        color: 'celestial',
        width: 2,
        dash: [3, 12],
        opacity: 0.7,
      },
    ],
  }),
  relation('lingering', 85, {
    shapes: [
      {
        layer: 'subject',
        d: ellipse(160, 300, 64),
        color: 'celestial',
        b: ['radial', 140, 280, 90, 0.29, 0.2],
        noise: 0.02,
      },
      planet(340, 160, 50),
    ],
    vectors: [{ layer: 'detail', d: 'M207 257Q262 230 302 192', color: 'celestial', width: 1.5 }],
  }),
  relation('complicated', 86, {
    lights: knots.map(([cx, cy]) => ({ cx, cy, r: 46, amount: 0.55 })),
    shapes: [
      {
        layer: 'subject',
        line: { points: trefoil, width: 16 },
        color: [
          ['orbit', 0],
          ['celestial', 0.5],
          ['cream', 0.9],
        ],
        b: 0.4,
        noise: 0.05,
      },
    ],
    vectors: [
      { layer: 'detail', d: toPath(trefoil), color: 'celestial', width: 1.5, opacity: 0.6 },
    ],
  }),
]

// ------------------------------------------------------------------ stamps

const EARTH = { cx: 240, cy: 250, r: 92 }
const continents = [
  'M190 190C215 170 250 178 252 205C256 230 230 236 222 258C214 282 186 280 178 255C170 232 172 205 190 190Z',
  'M268 230C292 220 318 236 314 262C310 290 290 316 270 312C254 308 262 282 258 262C254 246 256 236 268 230Z',
  'M200 300C222 292 246 300 240 320C232 334 206 334 196 320C190 312 192 304 200 300Z',
]

/** @returns {Scene} */
function stamp(
  /** @type {string} */ name,
  /** @type {number} */ seed,
  /** @type {import('../lib/halftone.mjs').ColorName} */ c,
  /** @type {Shape[]} */ extra = [],
) {
  return {
    ...BADGE,
    name: `stamp-leak-${name}`,
    seed,
    shapes: [
      // Uneven ink rim: dense dots with random gaps.
      {
        layer: 'bg',
        d: ellipse(240, 240, 206) + ellipse(240, 240, 178),
        color: c,
        b: 0.66,
        density: 0.72,
        noise: 0.16,
        lit: false,
      },
      {
        layer: 'bg',
        d: ellipse(240, 240, 168) + ellipse(240, 240, 160),
        color: c,
        b: 0.4,
        density: 0.6,
        noise: 0.1,
        lit: false,
      },
      // Earth: ocean dots, continents in leaves.
      {
        layer: 'subject',
        d: ellipse(EARTH.cx, EARTH.cy, EARTH.r),
        color: c,
        b: 0.4,
        density: 0.85,
        noise: 0.08,
        lit: false,
      },
      {
        layer: 'subject',
        d: continents.join(''),
        color: c,
        b: 0.86,
        noise: 0.06,
        density: 0.9,
        lit: false,
      },
      ...extra,
    ],
  }
}

/** Broken ring of arrows (rotate the key). */
function rotateArrows() {
  /** @type {Shape[]} */
  const out = []
  const r = 128
  for (const [a0, a1] of [
    [-150, -30],
    [30, 150],
  ]) {
    const pts = Array.from({ length: 31 }, (_, k) => {
      const a = ((a0 + ((a1 - a0) * k) / 30) * Math.PI) / 180
      return [240 + Math.cos(a) * r, 250 + Math.sin(a) * r]
    })
    out.push({
      layer: 'detail',
      line: { points: pts, width: 16 },
      color: 'signal',
      b: 0.7,
      noise: 0.05,
      lit: false,
    })
    const e = (a1 * Math.PI) / 180
    const tx = 240 + Math.cos(e) * r,
      ty = 250 + Math.sin(e) * r
    const tan = [-Math.sin(e), Math.cos(e)],
      nor = [Math.cos(e), Math.sin(e)]
    out.push({
      layer: 'detail',
      color: 'cream',
      b: 0.9,
      angle: (Math.atan2(tan[1], tan[0]) * 180) / Math.PI,
      lit: false,
      d: poly([
        [tx + tan[0] * 52, ty + tan[1] * 52],
        [tx + nor[0] * 32, ty + nor[1] * 32],
        [tx - nor[0] * 32, ty - nor[1] * 32],
      ]),
    })
  }
  return out
}

const stamps = [
  stamp('harmless', 91, 'celestial'),
  stamp('careful', 92, 'lavender', [
    {
      layer: 'detail',
      d: ellipse(240, 118, 16),
      color: [
        ['lavender', 0],
        ['cream', 0.95],
      ],
      b: 1,
      lit: false,
    },
  ]),
  stamp('danger', 93, 'signal', [
    {
      layer: 'detail',
      d: ellipse(240, 250, 140) + ellipse(240, 250, 118),
      color: 'signal',
      b: 0.72,
      noise: 0.06,
      lit: false,
    },
  ]),
  stamp('rotate', 94, 'signal', rotateArrows()),
]

export const objects = [cheese, babelFish, ...relations, ...stamps]
export { HOLES }
