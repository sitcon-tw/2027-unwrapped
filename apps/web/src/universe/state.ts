import type { UniverseScene } from '@unwrapped/model'

import { rgbOf, type Rgb } from './colors'

/** Fixed slot counts; they size the shader uniform arrays. */
export const MAX_NEBULAE = 6
export const MAX_PLANETS = 4
export const MAX_ORBITS = 6

export interface NebulaState {
  x: number
  y: number
  radius: number
  intensity: number
  color: Rgb
}

export interface PlanetState {
  x: number
  y: number
  /** 0 = absent slot. */
  radius: number
  halftone: number
  color: Rgb
}

/**
 * A scene flattened to numbers, so any two can be interpolated. Every
 * `UniverseScene` resolves to one; the renderer only ever draws these.
 */
export interface FrameState {
  camera: { x: number; y: number; zoom: number; rotation: number }
  nebulae: NebulaState[]
  planets: PlanetState[]
  /** Orbit count as a float: the fractional part fades the outermost orbit in. */
  orbitCount: number
  /** Tilt in radians, 0 = seen face-on (circles), towards pi/2 = edge-on. */
  orbitTilt: number
  /** Where the orbits and the particle disc are centred, and the first orbit's radius. */
  orbitCenter: { x: number; y: number }
  orbitBase: number
  blackHole: { x: number; y: number; radius: number }
  /** Lit particles as a float (commits). */
  particles: number
  palette: { base: Rgb; primary: Rgb; secondary: Rgb; accent: Rgb }
  /** Orbit index (float) and angle in radians of the 042° mark. */
  mark: { orbit: number; angle: number }
  seed: number
}

const DEG = Math.PI / 180

function finite(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback
}

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value))
}

/** Flatten a scene. Missing slots get zero size so they can grow from nothing. */
export function resolveScene(scene: UniverseScene): FrameState {
  const nebulae: NebulaState[] = []
  for (let i = 0; i < MAX_NEBULAE; i++) {
    const n = scene.nebula[i]
    nebulae.push(
      n
        ? {
            x: finite(n.center.x, 0),
            y: finite(n.center.y, 0),
            radius: clamp(finite(n.radius, 0.5), 0.01, 4),
            intensity: clamp(finite(n.intensity, 0), 0, 2),
            color: rgbOf(n.color),
          }
        : { x: 0, y: 0, radius: 0.5, intensity: 0, color: rgbOf(scene.palette.primary) },
    )
  }
  const planets: PlanetState[] = []
  for (let i = 0; i < MAX_PLANETS; i++) {
    const p = scene.planets[i]
    planets.push(
      p
        ? {
            x: finite(p.center.x, 0),
            y: finite(p.center.y, 0),
            radius: clamp(finite(p.radius, 0), 0, 6),
            halftone: clamp(finite(p.halftone, 0.5), 0, 1),
            color: rgbOf(p.color),
          }
        : { x: 0, y: 0, radius: 0, halftone: 0.5, color: rgbOf(scene.palette.primary) },
    )
  }

  const bhRadius = clamp(finite(scene.blackHole.radius, 0), 0, 4)
  const first = scene.planets[0]
  // Orbits ring the black hole when there is one, else the largest (first) planet, else the origin.
  const orbitCenter =
    bhRadius > 0
      ? { x: scene.blackHole.center.x, y: scene.blackHole.center.y }
      : first
        ? { x: first.center.x, y: first.center.y }
        : { x: 0, y: 0 }
  const anchor = bhRadius > 0 ? bhRadius * 2.1 : first ? first.radius * 1.35 : 0
  const orbitBase = Math.max(0.3, anchor)

  return {
    camera: {
      x: finite(scene.camera.center.x, 0),
      y: finite(scene.camera.center.y, 0),
      zoom: clamp(finite(scene.camera.zoom, 1), 0.05, 20),
      rotation: finite(scene.camera.rotation, 0) * DEG,
    },
    nebulae,
    planets,
    orbitCount: clamp(finite(scene.orbits.count, 0), 0, MAX_ORBITS),
    orbitTilt: clamp(finite(scene.orbits.tilt, 0), 0, 82) * DEG,
    orbitCenter,
    orbitBase,
    blackHole: {
      x: finite(scene.blackHole.center.x, 0),
      y: finite(scene.blackHole.center.y, 0),
      radius: bhRadius,
    },
    particles: Math.max(0, finite(scene.particles, 0)),
    palette: {
      base: rgbOf(scene.palette.base),
      primary: rgbOf(scene.palette.primary),
      secondary: rgbOf(scene.palette.secondary),
      accent: rgbOf(scene.palette.accent),
    },
    mark: {
      orbit: clamp(finite(scene.mark042.orbit, 0), 0, MAX_ORBITS - 1),
      angle: finite(scene.mark042.angle, 42) * DEG,
    },
    seed: scene.seed >>> 0,
  }
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
]

/** Shortest-path angle interpolation. */
function mixAngle(a: number, b: number, t: number): number {
  let d = (b - a) % (2 * Math.PI)
  if (d > Math.PI) d -= 2 * Math.PI
  if (d < -Math.PI) d += 2 * Math.PI
  return a + d * t
}

/**
 * Interpolate two frame states. A slot that is empty on one side keeps the
 * other side's place and colour and only grows or fades, so things appear in
 * place instead of flying in from the origin.
 */
export function lerpState(a: FrameState, b: FrameState, t: number): FrameState {
  if (t <= 0) return a
  if (t >= 1) return b
  const nebulae = a.nebulae.map((na, i) => {
    const nb = b.nebulae[i]!
    const sa = na.intensity === 0 ? { ...nb, intensity: 0 } : na
    const sb = nb.intensity === 0 ? { ...na, intensity: 0 } : nb
    return {
      x: mix(sa.x, sb.x, t),
      y: mix(sa.y, sb.y, t),
      radius: mix(sa.radius, sb.radius, t),
      intensity: mix(sa.intensity, sb.intensity, t),
      color: mixRgb(sa.color, sb.color, t),
    }
  })
  const planets = a.planets.map((pa, i) => {
    const pb = b.planets[i]!
    const sa = pa.radius === 0 ? { ...pb, radius: 0 } : pa
    const sb = pb.radius === 0 ? { ...pa, radius: 0 } : pb
    return {
      x: mix(sa.x, sb.x, t),
      y: mix(sa.y, sb.y, t),
      radius: mix(sa.radius, sb.radius, t),
      halftone: mix(sa.halftone, sb.halftone, t),
      color: mixRgb(sa.color, sb.color, t),
    }
  })
  const bhA = a.blackHole.radius === 0 ? { ...b.blackHole, radius: 0 } : a.blackHole
  const bhB = b.blackHole.radius === 0 ? { ...a.blackHole, radius: 0 } : b.blackHole
  return {
    camera: {
      x: mix(a.camera.x, b.camera.x, t),
      y: mix(a.camera.y, b.camera.y, t),
      // Zoom is multiplicative: interpolate in log space so a 1 -> 4 zoom feels even.
      zoom: Math.exp(mix(Math.log(a.camera.zoom), Math.log(b.camera.zoom), t)),
      rotation: mixAngle(a.camera.rotation, b.camera.rotation, t),
    },
    nebulae,
    planets,
    orbitCount: mix(a.orbitCount, b.orbitCount, t),
    orbitTilt: mix(a.orbitTilt, b.orbitTilt, t),
    orbitCenter: {
      x: mix(a.orbitCenter.x, b.orbitCenter.x, t),
      y: mix(a.orbitCenter.y, b.orbitCenter.y, t),
    },
    orbitBase: mix(a.orbitBase, b.orbitBase, t),
    blackHole: {
      x: mix(bhA.x, bhB.x, t),
      y: mix(bhA.y, bhB.y, t),
      radius: mix(bhA.radius, bhB.radius, t),
    },
    particles: mix(a.particles, b.particles, t),
    palette: {
      base: mixRgb(a.palette.base, b.palette.base, t),
      primary: mixRgb(a.palette.primary, b.palette.primary, t),
      secondary: mixRgb(a.palette.secondary, b.palette.secondary, t),
      accent: mixRgb(a.palette.accent, b.palette.accent, t),
    },
    mark: {
      orbit: mix(a.mark.orbit, b.mark.orbit, t),
      angle: mixAngle(a.mark.angle, b.mark.angle, t),
    },
    // The seed is identity, not a parameter: it switches at the start of a tween.
    seed: b.seed,
  }
}

/** Radius of orbit `i` (0-based) around the orbit centre. */
export function orbitRadius(state: FrameState, i: number): number {
  return state.orbitBase * (1 + 0.42 * i)
}

/** Rotation of every orbit ellipse's major axis, fixed per seed so it never jumps. */
export function orbitRoll(seed: number): number {
  return ((((seed >>> 8) % 1000) / 1000) * 0.5 - 0.25) * Math.PI * 0.5
}
