// The finale banner: "SITCON 2027" floating in the KV's black hole. The letters sit in the dark
// core, an accretion disc of halftone dots swirls around them (cream at the inner edge, then
// pink, lavender and orbit blue outwards), a dashed orbit crosses the sky and a "42" hides
// among the stars. The sky is seeded, so every person's string draws a slightly different one.

import type { Colour, Painter } from './ansi'

export const BANNER_WIDTH = 76
export const BANNER_HEIGHT = 19

export interface Cell {
  ch: string
  colour: Colour
}

// 5x5 glyphs, drawn two columns per pixel so they look square in a terminal cell.
const GLYPHS: Record<string, string[]> = {
  S: ['.####', '#....', '.###.', '....#', '####.'],
  I: ['#####', '..#..', '..#..', '..#..', '#####'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..'],
  C: ['.####', '#....', '#....', '#....', '.####'],
  O: ['.###.', '#...#', '#...#', '#...#', '.###.'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#'],
  '2': ['####.', '....#', '.###.', '#....', '#####'],
  '0': ['.###.', '#..##', '#.#.#', '##..#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '..#..'],
}
const PX = 2 // columns per glyph pixel
const GAP = 2 // columns between glyphs

/** Mulberry32: small deterministic PRNG. */
function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** FNV-1a of a string, for seeding. */
export function seedOf(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

function wordWidth(word: string): number {
  return word.length * (5 * PX + GAP) - GAP
}

/** Lit cells of a word, as "x,y" keys, with its top-left corner at (x0, y0). */
function stamp(word: string, x0: number, y0: number, into: Set<string>): void {
  let x = x0
  for (const ch of word) {
    const g = GLYPHS[ch]
    if (g)
      for (let gy = 0; gy < 5; gy++)
        for (let gx = 0; gx < 5; gx++)
          if (g[gy]![gx] === '#')
            for (let p = 0; p < PX; p++) into.add(`${x + gx * PX + p},${y0 + gy}`)
    x += 5 * PX + GAP
  }
}

/** Grid of the banner, without colour codes (tests read this). */
export function bannerGrid(seed: number): Cell[][] {
  const rand = rng(seed)
  const W = BANNER_WIDTH
  const H = BANNER_HEIGHT
  const grid: Cell[][] = Array.from({ length: H }, () =>
    Array.from({ length: W }, () => ({ ch: ' ', colour: 'starlightCream' })),
  )
  const put = (x: number, y: number, ch: string, colour: Colour) => {
    const xi = Math.round(x)
    const yi = Math.round(y)
    if (yi < 0 || yi >= H || xi < 0 || xi >= W) return
    grid[yi]![xi] = { ch, colour }
  }

  // Lettering: SITCON over 2027, centred.
  const lit = new Set<string>()
  const top = 3
  stamp('SITCON', Math.floor((W - wordWidth('SITCON')) / 2), top, lit)
  stamp('2027', Math.floor((W - wordWidth('2027')) / 2), top + 7, lit)
  const near = (x: number, y: number, d: number) => {
    for (let dy = -d; dy <= d; dy++)
      for (let dx = -2 * d; dx <= 2 * d; dx++) if (lit.has(`${x + dx},${y + dy}`)) return true
    return false
  }

  // The black hole: an ellipse around the lettering. Inside is (nearly) empty sky; the disc
  // glows brightest at its inner edge and thins out into dust.
  const cx = W / 2 - 0.5
  const cy = top + 5.5
  const a = 40
  const b = 9.6
  const phase = rand() * Math.PI * 2
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (x - cx) / a
      const dy = (y - cy) / b
      const r = Math.hypot(dx, dy)
      const theta = Math.atan2(dy, dx)
      // Swirl: the disc is lumpy along its angle, like the KV's spiral arms.
      const swirl =
        0.5 +
        0.35 * Math.sin(theta * 2 + r * 5 + phase) +
        0.15 * Math.sin(theta * 7 - r * 13 + phase * 2)
      let glow = 0
      if (r >= 0.86) glow = Math.exp(-Math.pow((r - 0.92) / 0.2, 2)) * (0.2 + swirl)
      else if (r >= 0.78) glow = Math.exp(-Math.pow((r - 0.86) / 0.05, 2)) * 0.6
      else continue // the dark core holds only the lettering
      glow += (rand() - 0.5) * 0.35
      if (glow < 0.22) {
        // Far sky: sparse dust.
        if (r > 0.95 && rand() < 0.05) put(x, y, '.', rand() < 0.5 ? 'orbitBlue' : 'celestialBlue')
        continue
      }
      // Halftone ramp: solid letters own '@', so the disc stays in dots and rings.
      const ch = glow > 0.8 ? 'O' : glow > 0.6 ? 'o' : glow > 0.42 ? ':' : '.'
      // Colour by depth into the disc, shifted by angle: pink leans left, blue leans right.
      const depth = (r - 0.86) / 0.3 + 0.25 * Math.cos(theta)
      const colour: Colour =
        glow > 0.95 || depth < 0.05
          ? 'starlightCream'
          : depth < 0.3
            ? 'signalPink'
            : depth < 0.55
              ? 'cosmicLavender'
              : depth < 0.8
                ? 'celestialBlue'
                : 'orbitBlue'
      put(x, y, ch, colour)
    }
  }

  // A dashed orbit sweeping across the sky.
  const tilt = -0.18 + rand() * 0.1
  for (let x = 0; x < W; x++) {
    const y = Math.round(H * 0.15 + x * tilt * 0.5 + Math.pow((x - W * 0.7) / W, 2) * 14)
    if (x % 3 === 2 || y < 0 || y >= H) continue
    // The orbit passes behind the black hole: never through its dark core.
    if (Math.hypot((x - cx) / a, (y - cy) / b) < 0.95) continue
    if (grid[y]![x]!.ch === ' ') put(x, y, x % 3 === 0 ? '-' : '.', 'celestialBlue')
  }

  // Stars and small planets in the empty corners.
  const marks: [string, Colour][] = [
    ['+', 'starlightCream'],
    ['+', 'celestialBlue'],
    ['*', 'signalPink'],
    ['o', 'starlightCream'],
    ['+', 'cosmicLavender'],
    ['*', 'starlightCream'],
  ]
  for (const [ch, colour] of marks) {
    for (let tries = 0; tries < 20; tries++) {
      const x = Math.floor(rand() * W)
      const y = Math.floor(rand() * H)
      if (grid[y]![x]!.ch !== ' ' && grid[y]![x]!.ch !== '.') continue
      const r = Math.hypot((x - cx) / a, (y - cy) / b)
      if (r < 1.05) continue
      put(x, y, ch, colour)
      break
    }
  }

  // The hidden 42: dim, somewhere in a corner of the sky.
  for (let tries = 0; tries < 40; tries++) {
    const x = Math.floor(rand() * (W - 1))
    const y = rand() < 0.5 ? Math.floor(rand() * 2) : H - 1 - Math.floor(rand() * 2)
    if (Math.hypot((x - cx) / a, (y - cy) / b) < 1.1) continue
    put(x, y, '4', 'orbitBlue')
    put(x + 1, y, '2', 'orbitBlue')
    break
  }

  // Letters last, with a clear moat so they read against the disc.
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (lit.has(`${x},${y}`)) {
        const row = y - top - (y >= top + 7 ? 7 : 0)
        put(x, y, '@', row <= 1 ? 'starlightCream' : row <= 3 ? 'celestialBlue' : 'cosmicLavender')
      } else if (near(x, y, 1)) {
        // A clear moat around every letter.
        grid[y]![x] = { ch: ' ', colour: 'starlightCream' }
      }
    }
  return grid
}

export function renderBanner(seed: number, paint: Painter): string {
  return bannerGrid(seed)
    .map((row) =>
      row
        .map((c) => (c.ch === ' ' ? ' ' : paint(c.colour, c.ch)))
        .join('')
        .replace(/\s+$/, ''),
    )
    .join('\n')
}
