import { createRandom, subSeed } from './random'
import { type FrameState, MAX_NEBULAE, orbitPlanePoint, orbitRoll } from './state'

/** Particle instances generated per seed; quality tiers draw a prefix of them. */
export const PARTICLE_CAPACITY = 5000
export const MAX_STARS = 16
export const MAX_LINES = 6
/** Bokeh discs per nebula: the key visual's light is clusters of overlapping plates. */
export const BOKEH_PER_NEBULA = 4

/** One bokeh disc of a nebula, relative to it (seeded, so it never jumps). */
export interface BokehSeed {
  /** Offset from the nebula centre, in nebula radii. */
  dx: number
  dy: number
  /** Disc radius in nebula radii. */
  radius: number
  /** Share of the nebula's intensity. */
  gain: number
}

export type StarKind = 'plus' | 'ring' | 'spark'

export interface Star {
  x: number
  y: number
  kind: StarKind
  /** Size in CSS px at a 390px-wide viewport; scaled with the short side. */
  size: number
}

/** Everything a seed decides. Pure: same seed, same layout. */
export interface SeedLayout {
  seed: number
  stars: Star[]
  /** Pairs of star indices joined by a star-map line. */
  lines: [number, number][]
  /** Per particle: radius 0..1, angle, jitter 0..1, brightness 0..1. */
  particles: Float32Array
  /** Offset into the nebula detail noise. */
  noiseOffset: [number, number]
  /** BOKEH_PER_NEBULA discs for each nebula slot. */
  bokeh: BokehSeed[]
}

export function createLayout(seed: number): SeedLayout {
  const starRand = createRandom(subSeed(seed, 1))
  const stars: Star[] = []
  for (let i = 0; i < MAX_STARS; i++) {
    const roll = starRand()
    const kind: StarKind = roll < 0.3 ? 'plus' : roll < 0.6 ? 'ring' : 'spark'
    stars.push({
      x: (starRand() * 2 - 1) * 1.9,
      y: (starRand() * 2 - 1) * 1.9,
      kind,
      size: kind === 'ring' ? 3 + starRand() * 2.5 : kind === 'plus' ? 3.5 + starRand() * 2 : 2,
    })
  }

  // Star-map lines: join a few stars to their nearest neighbour, never twice.
  const lines: [number, number][] = []
  const lineRand = createRandom(subSeed(seed, 2))
  const used = new Set<string>()
  for (let tries = 0; lines.length < MAX_LINES && tries < 40; tries++) {
    const a = Math.floor(lineRand() * MAX_STARS)
    let best = -1
    let bestD = Infinity
    for (let b = 0; b < MAX_STARS; b++) {
      if (b === a) continue
      const d = Math.hypot(stars[a]!.x - stars[b]!.x, stars[a]!.y - stars[b]!.y)
      if (d < bestD) {
        bestD = d
        best = b
      }
    }
    const key = a < best ? `${a}-${best}` : `${best}-${a}`
    if (best < 0 || used.has(key) || bestD > 1.1) continue
    used.add(key)
    lines.push([a, best])
  }

  const partRand = createRandom(subSeed(seed, 3))
  const particles = new Float32Array(PARTICLE_CAPACITY * 4)
  for (let i = 0; i < PARTICLE_CAPACITY; i++) {
    // Denser towards the centre, like a galactic disc.
    particles[i * 4] = Math.pow(partRand(), 1.6)
    particles[i * 4 + 1] = partRand() * Math.PI * 2
    particles[i * 4 + 2] = partRand()
    particles[i * 4 + 3] = Math.pow(partRand(), 2.2)
  }

  // The first disc of each cluster sits near the centre and is the brightest; the others
  // scatter around it, smaller and dimmer, overlapping like the key visual's 光 layer.
  const bokehRand = createRandom(subSeed(seed, 5))
  const bokeh: BokehSeed[] = []
  for (let n = 0; n < MAX_NEBULAE; n++)
    for (let k = 0; k < BOKEH_PER_NEBULA; k++) {
      const ang = bokehRand() * Math.PI * 2
      const dist = k === 0 ? bokehRand() * 0.2 : 0.35 + bokehRand() * 0.55
      bokeh.push({
        dx: Math.cos(ang) * dist,
        dy: Math.sin(ang) * dist,
        radius: k === 0 ? 0.7 + bokehRand() * 0.2 : 0.32 + bokehRand() * 0.3,
        gain: k === 0 ? 0.8 : 0.45 + bokehRand() * 0.35,
      })
    }

  const noiseRand = createRandom(subSeed(seed, 4))
  return {
    seed,
    stars,
    lines,
    particles,
    noiseOffset: [noiseRand() * 100, noiseRand() * 100],
    bokeh,
  }
}

/** Maps world coordinates to canvas pixels (origin bottom-left, as gl_FragCoord). */
export interface Projector {
  width: number
  height: number
  /** Pixels per world unit at zoom 1 (half the short side). */
  unit: number
  toPx(x: number, y: number, parallax?: number): [number, number]
}

export function createProjector(state: FrameState, width: number, height: number): Projector {
  const unit = 0.5 * Math.min(width, height)
  const { x: cx, y: cy, zoom, rotation } = state.camera
  const cos = Math.cos(-rotation)
  const sin = Math.sin(-rotation)
  return {
    width,
    height,
    unit,
    toPx(x, y, parallax = 1) {
      // Background stars move less than the scene: a hint of depth.
      const z = Math.pow(zoom, parallax)
      const dx = x - cx * parallax
      const dy = y - cy * parallax
      const rx = (dx * cos - dy * sin) * z
      const ry = (dx * sin + dy * cos) * z
      return [width / 2 + rx * unit, height / 2 + ry * unit]
    },
  }
}

/** World position of the 042° mark on its orbit. */
export function markPoint(state: FrameState): [number, number] {
  return orbitPoint(state, Math.round(state.mark.orbit), state.mark.angle)
}

/** World position on orbit `i` at eccentric anomaly `angle` (tilted and rolled). */
export function orbitPoint(state: FrameState, i: number, angle: number): [number, number] {
  const roll = orbitRoll(state.seed)
  const [px, py] = orbitPlanePoint(state, i, angle)
  const lx = px
  const ly = py * Math.cos(state.orbitTilt)
  return [
    state.orbitCenter.x + lx * Math.cos(roll) - ly * Math.sin(roll),
    state.orbitCenter.y + lx * Math.sin(roll) + ly * Math.cos(roll),
  ]
}
