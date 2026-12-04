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

/** Cheese wedge corners (3/4 top view, tip to the right, centred high). */
const C = {
  l1: [110, 150],
  l2: [330, 370],
  t: [990, 250],
  l1b: [110, 380],
  l2b: [330, 640],
  tb: [990, 420],
}
const TOP = poly([C.l1, C.l2, C.t])
const FRONT = poly([C.l2, C.t, C.tb, C.l2b])
const END = poly([C.l1, C.l2, C.l2b, C.l1b])

/**
 * 42 hole positions: rejection-sampled, non-overlapping, sorted largest first
 * (hole 1 is the biggest, brief §2). Top-face holes are squashed by the 3/4 view.
 */
function cheeseHoles() {
  const rand = prng(42)
  const faces = [
    { key: 'front', rings: flatten(FRONT), squash: 1, weight: 0.62 },
    { key: 'top', rings: flatten(TOP), squash: 0.5, weight: 0.24 },
    { key: 'end', rings: flatten(END), squash: 0.9, weight: 0.14 },
  ]
  /** @type {(Hole & { face: string })[]} */
  const holes = []
  const gap = 15
  // Radii fall geometrically from 38 to 9 px; each is placed in turn (largest first)
  // and shrinks a little whenever it cannot find room.
  for (let k = 0; k < 42; k++) {
    let r = 38 * (9 / 38) ** (k / 41)
    let placed = false
    for (let attempt = 0; !placed && attempt < 4000; attempt++) {
      if (attempt % 500 === 499) r *= 0.92
      const pick = rand()
      const face =
        pick < faces[0].weight
          ? faces[0]
          : pick < faces[0].weight + faces[1].weight
            ? faces[1]
            : faces[2]
      const xs = face.rings[0].map((p) => p[0]),
        ys = face.rings[0].map((p) => p[1])
      const x0 = Math.min(...xs),
        x1 = Math.max(...xs),
        y0 = Math.min(...ys),
        y1 = Math.max(...ys)
      const cx = x0 + rand() * (x1 - x0),
        cy = y0 + rand() * (y1 - y0)
      const rx = r * (face.key === 'top' ? 1.15 : 0.9),
        ry = Math.max(8, r * face.squash)
      // Whole hole plus a margin must sit on its face.
      const ok = [0, 1, 2, 3, 4, 5, 6, 7].every((q) => {
        const a = (q / 8) * Math.PI * 2
        return inside(
          face.rings,
          cx + Math.cos(a) * (rx + gap * 0.7),
          cy + Math.sin(a) * (ry + gap * 0.7),
        )
      })
      if (!ok) continue
      const d = (/** @type {Hole} */ h) =>
        Math.hypot(h.cx - cx, h.cy - cy) - Math.max(h.rx, h.ry) - Math.max(rx, ry)
      if (holes.some((h) => d(h) < gap * 1.3)) continue
      holes.push({ n: 0, cx: f1(cx), cy: f1(cy), rx: f1(rx), ry: f1(ry), face: face.key })
      placed = true
    }
  }
  if (holes.length < 42) throw new Error(`cheese: placed only ${holes.length} holes`)
  holes.sort((a, b) => b.rx * b.ry - a.rx * a.ry).forEach((h, k) => (h.n = k + 1))
  return holes
}

const HOLES = cheeseHoles()
const holesOn = (/** @type {string} */ face) => ({
  list: HOLES.filter((h) => h.face === face),
  openColor: /** @type {const} */ ('lavender'),
  rim: 1.0,
  push: 0.4,
})

/** @type {Scene} */
const cheese = {
  name: 'cheese',
  titleKey: 'act3.cheese',
  width: 1080,
  height: 880,
  cells: 72,
  seed: 31,
  shapes: [
    // End face in shadow: rings.
    {
      layer: 'subject',
      d: END,
      color: 'lavender',
      b: ['linear', 110, 260, 330, 520, 0.27, 0.12],
      noise: 0.04,
      holes: holesOn('end'),
    },
    // Front cut face: medium solid dots.
    {
      layer: 'subject',
      d: FRONT,
      color: 'lavender',
      b: ['linear', 330, 640, 990, 250, 0.4, 0.68],
      noise: 0.06,
      holes: holesOn('front'),
    },
    // Top face: leaves, cream along the lit edges.
    {
      layer: 'subject',
      d: TOP,
      color: [
        ['signal', 0],
        ['cream', 0.93],
      ],
      b: ['linear', 330, 370, 700, 200, 0.8, 1],
      noise: 0.07,
      angle: -10,
      holes: holesOn('top'),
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
    titleKey: 'act1.babelFish',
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
  /** @type {string} */ key,
  /** @type {number} */ seed,
  /** @type {Partial<Scene>} */ rest,
) {
  const f = frame('orbit')
  return {
    ...BADGE,
    name: `badge-relation-${name}`,
    titleKey: `act1.relation${key}`,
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
  relation('single', 'Single', 81, {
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
  relation('steady', 'Steady', 82, {
    shapes: [planet(240, 240, 82)],
    vectors: [
      { layer: 'detail', d: ellipse(240, 240, 168, 58, -18), color: 'celestial', width: 3 },
    ],
  }),
  relation('triangle', 'Triangle', 83, {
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
  relation('long-distance', 'LongDistance', 84, {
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
  relation('lingering', 'Lingering', 85, {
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
  relation('complicated', 'Complicated', 86, {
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
  /** @type {string} */ key,
  /** @type {number} */ seed,
  /** @type {import('../lib/halftone.mjs').ColorName} */ c,
  /** @type {Shape[]} */ extra = [],
) {
  return {
    ...BADGE,
    name: `stamp-leak-${name}`,
    titleKey: `act2.leakLevel${key}`,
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
  stamp('harmless', 'Harmless', 91, 'celestial'),
  stamp('careful', 'Careful', 92, 'lavender', [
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
  stamp('danger', 'Danger', 93, 'signal', [
    {
      layer: 'detail',
      d: ellipse(240, 250, 140) + ellipse(240, 250, 118),
      color: 'signal',
      b: 0.72,
      noise: 0.06,
      lit: false,
    },
  ]),
  stamp('rotate', 'Rotate', 94, 'signal', rotateArrows()),
]

export const objects = [cheese, babelFish, ...relations, ...stamps]
export { HOLES }
