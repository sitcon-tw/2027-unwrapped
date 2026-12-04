// Brief §1: eight place illustrations, 1080×1080, grid = width / 72.
// Every scene has the same subject: a glowing laptop screen (densest leaves).
// Each hides one 42, drawn in dot-matrix no taller than 4 grid cells (60 px).
import { ellipse, poly, rect, roundRect } from '../lib/geom.mjs'
import { laptop, PLACE_NEBULA, PLACE_VIGNETTE } from './common.mjs'

/** @typedef {import('../lib/halftone.mjs').Scene} Scene */

const base = {
  width: 1080,
  height: 1080,
  cells: 72,
  vignette: PLACE_VIGNETTE,
  nebula: PLACE_NEBULA,
}
const DIGIT_PITCH = 9 // 5 rows → 45 px tall, under the 60 px limit

/** @type {Scene} */
const fastFood = {
  ...base,
  name: 'place-fast-food',
  titleKey: 'act1.placeFastFood',
  seed: 11,
  lights: [{ cx: 560, cy: 640, r: 420, amount: 0.22 }],
  shapes: [
    // Wall pillar beside the window.
    { layer: 'bg', d: rect(0, 0, 1080, 1080), color: 'orbit', b: 0.22, density: 0.55 },
    // Night street outside: very sparse rings.
    { layer: 'bg', d: rect(250, 60, 790, 600), color: 'orbit', b: 0.12, density: 0.32 },
    // Far street lamps.
    { layer: 'bg', d: ellipse(420, 360, 22), color: 'celestial', b: 0.5, noise: 0.1 },
    { layer: 'bg', d: ellipse(560, 330, 16), color: 'celestial', b: 0.42, noise: 0.1 },
    // Window frame and mullion.
    {
      layer: 'subject',
      d: rect(250, 60, 790, 600) + rect(268, 78, 754, 564),
      color: 'orbit',
      b: 0.4,
      noise: 0.03,
    },
    { layer: 'subject', d: rect(640, 78, 18, 564), color: 'orbit', b: 0.38, noise: 0.03 },
    // Lightbox sign reflected in the glass (Signal Pink, < 5 % of the canvas).
    {
      layer: 'detail',
      d: roundRect(730, 150, 230, 105, 16),
      color: [
        ['signal', 0],
        ['cream', 0.93],
      ],
      b: ['radial', 845, 200, 140, 0.95, 0.62],
      noise: 0.12,
      density: 0.9,
      angle: 0,
    },
    // Wall clock reading 3:42.
    {
      layer: 'detail',
      d: ellipse(125, 230, 88) + ellipse(125, 230, 70),
      color: 'celestial',
      b: 0.5,
      noise: 0.04,
    },
    // Table top and its shadowed front.
    {
      layer: 'subject',
      d: poly([
        [0, 690],
        [1080, 690],
        [1080, 760],
        [0, 760],
      ]),
      color: 'orbit',
      b: ['linear', 0, 690, 0, 760, 0.5, 0.38],
      noise: 0.05,
    },
    { layer: 'subject', d: rect(0, 760, 1080, 320), color: 'orbit', b: 0.14, density: 0.7 },
    // Drink: cup, lid, straw.
    {
      layer: 'detail',
      d: poly([
        [810, 560],
        [900, 560],
        [888, 700],
        [822, 700],
      ]),
      color: 'celestial',
      b: ['linear', 810, 0, 900, 0, 0.62, 0.38],
    },
    { layer: 'detail', d: roundRect(800, 545, 110, 22, 8), color: 'celestial', b: 0.68 },
    {
      layer: 'detail',
      line: {
        points: [
          [862, 548],
          [880, 470],
          [905, 452],
        ],
        width: 12,
      },
      color: 'signal',
      b: 0.55,
    },
    ...laptop({ cx: 520, base: 700, w: 330 }),
  ],
  digits: [{ text: '3:42', x: 75, y: 211, pitch: DIGIT_PITCH, color: 'cream', clear: 6 }],
}

/** @type {Scene} */
const topBunk = {
  ...base,
  name: 'place-top-bunk',
  titleKey: 'act1.placeTopBunk',
  seed: 22,
  lights: [{ cx: 600, cy: 330, r: 520, amount: 0.3 }],
  shapes: [
    // Ceiling seen from below, lit by the laptop.
    {
      layer: 'bg',
      d: poly([
        [0, 0],
        [1080, 0],
        [1080, 600],
        [0, 760],
      ]),
      color: 'orbit',
      b: 0.3,
      density: 0.9,
    },
    // Wall below the ceiling seam (dark).
    {
      layer: 'bg',
      d: poly([
        [0, 760],
        [1080, 600],
        [1080, 1080],
        [0, 1080],
      ]),
      color: 'orbit',
      b: 0.12,
      density: 0.6,
    },
    // Pool of screen light on the ceiling: leaves at its centre.
    {
      layer: 'glow',
      d: ellipse(600, 300, 250, 170, -8),
      color: [
        ['celestial', 0],
        ['cream', 0.9],
      ],
      b: ['radial', 600, 300, 260, 1, 0.55],
      noise: 0.08,
      lit: false,
    },
    // Underside of the bed board (dark rings) with a lit edge.
    {
      layer: 'subject',
      d: poly([
        [0, 690],
        [1080, 540],
        [1080, 700],
        [0, 880],
      ]),
      color: 'orbit',
      b: 0.15,
      noise: 0.05,
      lit: false,
    },
    {
      layer: 'subject',
      d: poly([
        [0, 680],
        [1080, 530],
        [1080, 560],
        [0, 712],
      ]),
      color: 'celestial',
      b: 0.58,
      lit: false,
    },
    // Laptop lid peeking over the board edge, its back to us; the glow rises from behind it.
    {
      layer: 'glow',
      d: poly([
        [520, 600],
        [760, 566],
        [770, 590],
        [528, 626],
      ]),
      color: 'cream',
      b: 0.95,
      lit: false,
      angle: -8,
    },
    // Blanket corner hanging down.
    {
      layer: 'detail',
      d: 'M760 650C830 640 930 620 990 610C1010 720 1000 860 980 980C930 1010 880 1030 840 1050C850 950 820 820 760 650Z',
      color: 'celestial',
      b: ['linear', 760, 0, 1000, 0, 0.32, 0.6],
      noise: 0.08,
      lit: false,
    },
    // Room-number plate at the foot of the bed.
    {
      layer: 'detail',
      d: roundRect(80, 750, 130, 80, 10),
      color: 'celestial',
      b: 0.42,
      lit: false,
    },
  ],
  digits: [{ text: '42', x: 117, y: 772, pitch: DIGIT_PITCH, color: 'cream', clear: 4 }],
}

/** @type {Scene} */
const hackathon = {
  ...base,
  name: 'place-hackathon',
  titleKey: 'act1.placeHackathon',
  seed: 33,
  lights: [{ cx: 560, cy: 740, r: 380, amount: 0.22 }],
  shapes: [
    // Floor, seen from above: sparse.
    { layer: 'bg', d: rect(0, 0, 1080, 1080), color: 'orbit', b: 0.14, density: 0.5 },
    // Projection screen far away with the countdown.
    {
      layer: 'bg',
      d: poly([
        [330, 60],
        [750, 60],
        [770, 250],
        [310, 250],
      ]),
      color: [
        ['celestial', 0],
        ['cream', 0.92],
      ],
      b: ['radial', 540, 150, 300, 0.9, 0.66],
      noise: 0.08,
      angle: 0,
      lit: false,
    },
    // Sleeping bags.
    {
      layer: 'subject',
      d: ellipse(210, 560, 230, 95, 62),
      color: 'orbit',
      b: ['linear', 120, 380, 300, 760, 0.48, 0.32],
      noise: 0.06,
    },
    {
      layer: 'subject',
      d: ellipse(880, 470, 220, 85, -55),
      color: 'orbit',
      b: ['linear', 960, 300, 800, 640, 0.45, 0.3],
      noise: 0.06,
    },
    // Other laptops, closed and dim.
    { layer: 'detail', d: roundRect(700, 820, 150, 100, 10), color: 'orbit', b: 0.4 },
    { layer: 'detail', d: roundRect(120, 860, 130, 90, 10), color: 'orbit', b: 0.36 },
    // Extension cord and power strip.
    {
      layer: 'detail',
      line: {
        points: [
          [0, 330],
          [180, 300],
          [380, 360],
          [470, 460],
          [440, 600],
          [520, 690],
        ],
        width: 13,
      },
      color: 'celestial',
      b: 0.5,
    },
    {
      layer: 'detail',
      line: {
        points: [
          [600, 980],
          [760, 960],
          [880, 1000],
          [1080, 940],
        ],
        width: 13,
      },
      color: 'celestial',
      b: 0.5,
    },
    { layer: 'detail', d: roundRect(560, 950, 120, 50, 10), color: 'celestial', b: 0.58 },
    ...laptop({ cx: 540, base: 780, w: 320, open: 0.56, deckDepth: 0.3 }),
  ],
  digits: [{ text: '0:42', x: 484, y: 128, pitch: DIGIT_PITCH, color: 'cream', clear: 8 }],
}

/** @type {Scene} */
const lastTrain = {
  ...base,
  name: 'place-last-train',
  titleKey: 'act1.placeLastTrain',
  seed: 44,
  lights: [{ cx: 540, cy: 600, r: 360, amount: 0.2 }],
  shapes: [
    // Car wall.
    { layer: 'bg', d: rect(0, 0, 1080, 1080), color: 'orbit', b: 0.32, density: 0.8 },
    // Windows onto the dark tunnel.
    { layer: 'bg', d: roundRect(90, 150, 380, 300, 40), color: 'orbit', b: 0.08, density: 0.5 },
    { layer: 'bg', d: roundRect(610, 150, 380, 300, 40), color: 'orbit', b: 0.08, density: 0.5 },
    // Tunnel lights streaking past: one row of leaves per window.
    {
      layer: 'detail',
      d: rect(110, 285, 340, 16),
      color: [
        ['celestial', 0],
        ['cream', 0.95],
      ],
      b: 0.92,
      angle: 0,
      lit: false,
    },
    {
      layer: 'detail',
      d: rect(630, 285, 340, 16),
      color: [
        ['celestial', 0],
        ['cream', 0.95],
      ],
      b: 0.92,
      angle: 0,
      lit: false,
    },
    // Car number panel between the windows.
    { layer: 'detail', d: roundRect(486, 190, 108, 80, 8), color: 'celestial', b: 0.4, lit: false },
    // Backrest, seat, floor.
    {
      layer: 'subject',
      d: rect(30, 500, 1020, 140),
      color: 'orbit',
      b: ['linear', 0, 500, 0, 640, 0.36, 0.46],
      noise: 0.04,
    },
    { layer: 'subject', d: roundRect(20, 640, 1040, 90, 20), color: 'orbit', b: 0.5, noise: 0.04 },
    { layer: 'bg', d: rect(0, 730, 1080, 350), color: 'orbit', b: 0.12, density: 0.6 },
    // Handrails.
    {
      layer: 'detail',
      line: {
        points: [
          [0, 70],
          [1080, 70],
        ],
        width: 14,
      },
      color: 'celestial',
      b: 0.62,
      lit: false,
    },
    {
      layer: 'detail',
      line: {
        points: [
          [60, 70],
          [60, 1080],
        ],
        width: 14,
      },
      color: 'celestial',
      b: 0.6,
      lit: false,
    },
    {
      layer: 'detail',
      line: {
        points: [
          [1020, 70],
          [1020, 1080],
        ],
        width: 14,
      },
      color: 'celestial',
      b: 0.6,
      lit: false,
    },
    // Knees under the laptop.
    {
      layer: 'subject',
      d: roundRect(390, 690, 130, 300, 50) + roundRect(560, 690, 130, 300, 50),
      color: 'orbit',
      b: 0.3,
    },
    ...laptop({ cx: 540, base: 680, w: 300 }),
  ],
  digits: [{ text: '42', x: 525, y: 211, pitch: DIGIT_PITCH, color: 'cream', clear: 4 }],
}

/** @type {Scene} */
const backRow = {
  ...base,
  name: 'place-back-row',
  titleKey: 'act1.placeBackRow',
  seed: 55,
  lights: [{ cx: 540, cy: 800, r: 360, amount: 0.2 }],
  shapes: [
    // Classroom wall.
    { layer: 'bg', d: rect(0, 0, 1080, 1080), color: 'orbit', b: 0.24, density: 0.6 },
    // Blackboard: a big field of rings.
    {
      layer: 'bg',
      d: rect(250, 80, 580, 260),
      color: 'celestial',
      b: 0.2,
      density: 0.95,
      noise: 0.03,
    },
    {
      layer: 'bg',
      d: rect(236, 66, 608, 288) + rect(250, 80, 580, 260),
      color: 'orbit',
      b: 0.44,
      noise: 0.02,
    },
    // Rows of chair backs, growing toward the viewer, regular medium density.
    ...[0, 1, 2, 3, 4, 5].map((k) => ({
      layer: /** @type {const} */ ('subject'),
      d: roundRect(70 + k * 160, 400, 120, 70, 14),
      color: /** @type {const} */ ('orbit'),
      b: 0.44,
      noise: 0.02,
    })),
    ...[0, 1, 2, 3, 4].map((k) => ({
      layer: /** @type {const} */ ('subject'),
      d: roundRect(20 + k * 220, 500, 170, 100, 18),
      color: /** @type {const} */ ('orbit'),
      b: 0.48,
      noise: 0.02,
    })),
    ...[0, 1, 2, 3].map((k) => ({
      layer: /** @type {const} */ ('subject'),
      d: roundRect(-60 + k * 330, 640, 260, 140, 24),
      color: /** @type {const} */ ('orbit'),
      b: 0.52,
      noise: 0.02,
    })),
    // Own desk.
    {
      layer: 'subject',
      d: poly([
        [0, 840],
        [1080, 840],
        [1080, 1080],
        [0, 1080],
      ]),
      color: 'orbit',
      b: ['linear', 0, 840, 0, 1080, 0.4, 0.2],
      noise: 0.04,
    },
    ...laptop({ cx: 540, base: 900, w: 360, open: 0.48, deckDepth: 0.16 }),
  ],
  digits: [{ text: '42', x: 768, y: 290, pitch: 8, color: 'cream', clear: 4 }],
}

/** @type {Scene} */
const library = {
  ...base,
  name: 'place-library',
  titleKey: 'act1.placeLibrary',
  seed: 66,
  lights: [{ cx: 380, cy: 640, r: 300, amount: 0.18 }],
  shapes: [
    { layer: 'bg', d: rect(0, 0, 1080, 1080), color: 'orbit', b: 0.2, density: 0.55 },
    // Daylight window: broad solid dots, dimmer than the screen.
    {
      layer: 'bg',
      d: rect(40, 50, 500, 620),
      color: 'celestial',
      b: ['linear', 40, 50, 540, 670, 0.64, 0.46],
      noise: 0.06,
      lit: false,
    },
    {
      layer: 'bg',
      d: rect(40, 50, 500, 620) + rect(58, 68, 464, 584),
      color: 'orbit',
      b: 0.36,
      noise: 0.02,
      lit: false,
    },
    {
      layer: 'bg',
      d: rect(281, 68, 18, 584) + rect(58, 352, 464, 18),
      color: 'orbit',
      b: 0.34,
      noise: 0.02,
      lit: false,
    },
    // Bookshelf: shelves and spines.
    { layer: 'subject', d: rect(600, 40, 440, 640), color: 'orbit', b: 0.14, density: 0.8 },
    ...[0, 1, 2].flatMap((row) => {
      const y = 60 + row * 205
      const widths = [
        [34, 150],
        [44, 170],
        [28, 135],
        [52, 160],
        [36, 175],
        [40, 150],
        [30, 120],
        [46, 165],
        [38, 140],
        [42, 170],
      ]
      let x = 615
      /** @type {import('../lib/halftone.mjs').Shape[]} */
      const out = []
      widths.forEach(([w, h], k) => {
        const ww = row === 1 && k === 3 ? 66 : w
        if (x + ww > 1030) return
        out.push({
          layer: 'subject',
          d: rect(x, y + 175 - h, ww - 6, h),
          color: k % 3 === 0 ? 'celestial' : 'orbit',
          b: 0.36 + ((k * 7 + row * 3) % 5) * 0.04,
          noise: 0.03,
        })
        x += ww
      })
      out.push({
        layer: 'subject',
        d: rect(600, y + 178, 440, 16),
        color: 'orbit',
        b: 0.45,
        noise: 0.02,
      })
      return out
    }),
    // Long table: sparse.
    { layer: 'subject', d: rect(0, 720, 1080, 70), color: 'orbit', b: 0.32, density: 0.75 },
    { layer: 'subject', d: rect(0, 790, 1080, 290), color: 'orbit', b: 0.1, density: 0.45 },
    // Stack of books on the table.
    { layer: 'detail', d: rect(700, 676, 230, 44), color: 'orbit', b: 0.46 },
    { layer: 'detail', d: rect(716, 632, 200, 44), color: 'celestial', b: 0.5 },
    { layer: 'detail', d: rect(690, 594, 220, 38), color: 'orbit', b: 0.42 },
    ...laptop({ cx: 380, base: 712, w: 300 }),
  ],
  // Call number on the wide spine (shelf 2, fourth book: x 721–781, y 280–440), stacked like a label.
  digits: [{ text: '4\n2', x: 745, y: 320, pitch: 6, color: 'cream', clear: 3 }],
}

/** @type {Scene} */
const airport = {
  ...base,
  name: 'place-airport',
  titleKey: 'act1.placeAirport',
  seed: 77,
  lights: [{ cx: 680, cy: 700, r: 320, amount: 0.2 }],
  shapes: [
    // Wall and floor.
    { layer: 'bg', d: rect(0, 0, 1080, 1080), color: 'orbit', b: 0.18, density: 0.55 },
    // Sky beyond the glass: sparse.
    { layer: 'bg', d: rect(0, 40, 1080, 560), color: 'orbit', b: 0.12, density: 0.35 },
    // Plane silhouette: fuselage, wing, tail.
    {
      layer: 'bg',
      d:
        roundRect(240, 300, 600, 70, 35) +
        poly([
          [480, 340],
          [660, 340],
          [560, 440],
          [500, 440],
        ]) +
        poly([
          [760, 310],
          [800, 220],
          [840, 220],
          [830, 320],
        ]) +
        poly([
          [820, 335],
          [900, 330],
          [900, 350],
          [820, 355],
        ]),
      color: 'celestial',
      b: 0.5,
      noise: 0.04,
      lit: false,
    },
    // Window mullions.
    ...[0, 270, 540, 810, 1062].map((x) => ({
      layer: /** @type {const} */ ('subject'),
      d: rect(x, 40, 18, 560),
      color: /** @type {const} */ ('orbit'),
      b: 0.36,
      noise: 0.02,
      lit: false,
    })),
    { layer: 'subject', d: rect(0, 590, 1080, 20), color: 'orbit', b: 0.4, noise: 0.02 },
    // Gate sign hanging in front of the glass.
    { layer: 'detail', d: roundRect(70, 90, 170, 90, 12), color: 'celestial', b: 0.58, lit: false },
    // Row of seats.
    ...[0, 1, 2, 3].map((k) => ({
      layer: /** @type {const} */ ('subject'),
      d: roundRect(40 + k * 125, 640, 110, 160, 22),
      color: /** @type {const} */ ('orbit'),
      b: 0.4,
      noise: 0.04,
    })),
    { layer: 'subject', d: rect(30, 800, 500, 20), color: 'orbit', b: 0.45 },
    // Suitcase with handle, the laptop sits on it.
    {
      layer: 'detail',
      d: roundRect(560, 720, 250, 290, 26),
      color: 'orbit',
      b: ['linear', 560, 0, 810, 0, 0.5, 0.34],
      noise: 0.04,
    },
    {
      layer: 'detail',
      d: rect(580, 760, 210, 12) + rect(580, 880, 210, 12),
      color: 'celestial',
      b: 0.45,
    },
    ...laptop({ cx: 685, base: 712, w: 260, deckDepth: 0.06 }),
  ],
  digits: [{ text: '42', x: 128, y: 117, pitch: DIGIT_PITCH, color: 'cream', clear: 6 }],
}

/** @type {Scene} */
const cafe = {
  ...base,
  name: 'place-cafe',
  titleKey: 'act1.placeCafe',
  seed: 88,
  lights: [{ cx: 470, cy: 600, r: 380, amount: 0.2 }],
  shapes: [
    // Back wall, medium.
    {
      layer: 'bg',
      d: rect(0, 0, 1080, 1080),
      color: 'celestial',
      b: ['linear', 0, 0, 0, 900, 0.34, 0.22],
      density: 0.75,
    },
    // Wall socket.
    { layer: 'detail', d: roundRect(880, 560, 90, 120, 12), color: 'celestial', b: 0.55 },
    { layer: 'detail', d: rect(905, 590, 12, 24) + rect(933, 590, 12, 24), color: 'orbit', b: 0.1 },
    // Round table top (sparse) and pedestal.
    { layer: 'subject', d: ellipse(520, 780, 430, 90), color: 'orbit', b: 0.32, density: 0.8 },
    { layer: 'subject', d: rect(495, 868, 50, 212), color: 'orbit', b: 0.24, density: 0.9 },
    // Coffee cup with sleeve (order number on the sleeve) and saucer.
    { layer: 'detail', d: ellipse(840, 768, 85, 20), color: 'celestial', b: 0.5 },
    {
      layer: 'detail',
      d: poly([
        [780, 610],
        [900, 610],
        [888, 760],
        [792, 760],
      ]),
      color: [
        ['celestial', 0],
        ['cream', 0.88],
      ],
      b: ['linear', 780, 0, 900, 0, 0.86, 0.52],
      noise: 0.07,
      angle: 90,
    },
    {
      layer: 'detail',
      d: poly([
        [784, 650],
        [897, 650],
        [892, 712],
        [789, 712],
      ]),
      color: 'orbit',
      b: 0.5,
      noise: 0.02,
    },
    {
      layer: 'detail',
      d: ellipse(906, 680, 24, 34) + ellipse(906, 680, 12, 20),
      color: 'celestial',
      b: 0.5,
    },
    // Charging cable running to the socket.
    {
      layer: 'detail',
      line: {
        points: [
          [650, 760],
          [700, 800],
          [760, 815],
          [990, 800],
          [1000, 720],
          [925, 690],
        ],
        width: 11,
      },
      color: 'celestial',
      b: 0.5,
      lit: false,
    },
    ...laptop({ cx: 450, base: 760, w: 350 }),
  ],
  digits: [{ text: '42', x: 813, y: 663, pitch: 7, color: 'cream', clear: 2 }],
}

export const places = [fastFood, topBunk, hackathon, lastTrain, backRow, library, airport, cafe]
