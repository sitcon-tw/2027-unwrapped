import type { UniverseFocus, UniverseScene } from '@unwrapped/model'

import { rgbOf, type Rgb } from './colors'

/** Fixed slot counts; they size the shader uniform arrays. */
export const MAX_NEBULAE = 8
/** Planet slots; the field shader's arrays are sized to match (shaders.ts). */
export const MAX_PLANETS = 10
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
  /** 1 = normal, FOCUS_DIM (0.6) = dimmed because another planet has the focus. */
  emphasis: number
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
  /** Where the orbits and the particle disc are centred, and the first orbit's semi-major axis. */
  orbitCenter: { x: number; y: number }
  orbitBase: number
  /** Scale of the particle disc (the first orbit's radius unless the scene widens the orbits). */
  discBase: number
  blackHole: { x: number; y: number; radius: number }
  /** Particles (commits) as a float. */
  particles: number
  /** Fraction of particles lit, 0..1, from the disc centre outwards. */
  litRatio: number
  /** Black-hole swirl rate multiplier. */
  vortexSpeed: number
  palette: { base: Rgb; primary: Rgb; secondary: Rgb; accent: Rgb }
  /** Orbit index (float) and angle in radians of the 042° mark. */
  mark: { orbit: number; angle: number }
  seed: number
}

const DEG = Math.PI / 180

/** Brightness of planets that do not have the focus (storyboard 1.3: the rest at 60%). */
export const FOCUS_DIM = 0.6

/**
 * Base camera for a focus: the framed body's centre and the zoom that gives it
 * a fixed on-screen size. The scene's camera is applied on top of it.
 */
export function framing(
  focus: UniverseFocus,
  planets: readonly PlanetState[],
  bhRadius: number,
  bhCenter: { x: number; y: number },
  orbitCenter: { x: number; y: number },
  orbitBase: number,
  orbitCount: number,
): { x: number; y: number; zoom: number } {
  switch (focus.target) {
    case 'planet': {
      const p = planets[Math.min(MAX_PLANETS - 1, Math.max(0, Math.round(focus.index ?? 0)))]
      if (!p || p.radius <= 0) break
      // Radius reads as half of half the short side: a quarter of the frame.
      return { x: p.x, y: p.y, zoom: clamp(0.5 / p.radius, 0.05, 20) }
    }
    case 'blackHole':
      if (bhRadius <= 0) break
      return { x: bhCenter.x, y: bhCenter.y, zoom: clamp(0.34 / bhRadius, 0.05, 20) }
    case 'orbits': {
      const last = Math.max(0, Math.ceil(orbitCount) - 1)
      // Frame on the outer semi-major axis: the far side of an eccentric orbit may leave
      // the frame, as orbits do in the key visual.
      const outer = orbitRadius({ orbitBase }, last)
      return { x: orbitCenter.x, y: orbitCenter.y, zoom: clamp(0.9 / outer, 0.05, 20) }
    }
    case 'overview':
      break
  }
  return { x: 0, y: 0, zoom: 1 }
}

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
            emphasis: 1,
          }
        : {
            x: 0,
            y: 0,
            radius: 0,
            halftone: 0.5,
            color: rgbOf(scene.palette.primary),
            emphasis: 1,
          },
    )
  }

  const bhRadius = clamp(finite(scene.blackHole.radius, 0), 0, 4)
  const first = scene.planets[0]
  // Orbits ring the black hole when there is one, else the largest (first) planet, else the origin.
  const orbitCenter = scene.orbits.center
    ? { x: finite(scene.orbits.center.x, 0), y: finite(scene.orbits.center.y, 0) }
    : bhRadius > 0
      ? { x: scene.blackHole.center.x, y: scene.blackHole.center.y }
      : first
        ? { x: first.center.x, y: first.center.y }
        : { x: 0, y: 0 }
  const anchor = bhRadius > 0 ? bhRadius * 2.1 : first ? first.radius * 1.35 : 0
  const discBase = Math.max(0.3, anchor)
  const orbitBase =
    scene.orbits.radius !== undefined
      ? clamp(finite(scene.orbits.radius, discBase), 0.05, 8)
      : discBase
  const orbitCount = clamp(finite(scene.orbits.count, 0), 0, MAX_ORBITS)

  const focus = scene.focus ?? { target: 'overview' }
  if (focus.target === 'planet') {
    const index = clamp(Math.round(finite(focus.index ?? 0, 0)), 0, MAX_PLANETS - 1)
    if (planets[index]!.radius > 0) {
      planets.forEach((p, i) => (p.emphasis = i === index ? 1 : FOCUS_DIM))
    }
  }
  const frame = framing(
    focus,
    planets,
    bhRadius,
    scene.blackHole.center,
    orbitCenter,
    orbitBase,
    orbitCount,
  )

  return {
    camera: {
      x: frame.x + finite(scene.camera.center.x, 0),
      y: frame.y + finite(scene.camera.center.y, 0),
      zoom: clamp(frame.zoom * finite(scene.camera.zoom, 1), 0.05, 20),
      rotation: finite(scene.camera.rotation, 0) * DEG,
    },
    nebulae,
    planets,
    orbitCount,
    orbitTilt: clamp(finite(scene.orbits.tilt, 0), 0, 82) * DEG,
    orbitCenter,
    orbitBase,
    discBase,
    blackHole: {
      x: finite(scene.blackHole.center.x, 0),
      y: finite(scene.blackHole.center.y, 0),
      radius: bhRadius,
    },
    particles: Math.max(0, finite(scene.particles, 0)),
    litRatio: clamp(finite(scene.litRatio ?? 1, 1), 0, 1),
    vortexSpeed: clamp(finite(scene.vortexSpeed ?? 1, 1), 0, 8),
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
      emphasis: mix(sa.emphasis, sb.emphasis, t),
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
    discBase: mix(a.discBase, b.discBase, t),
    blackHole: {
      x: mix(bhA.x, bhB.x, t),
      y: mix(bhA.y, bhB.y, t),
      radius: mix(bhA.radius, bhB.radius, t),
    },
    particles: mix(a.particles, b.particles, t),
    litRatio: mix(a.litRatio, b.litRatio, t),
    vortexSpeed: mix(a.vortexSpeed, b.vortexSpeed, t),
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

/**
 * Orbit geometry, as in the key visual: not a bullseye of equal rings but a family of
 * ellipses sharing one focus (the orbit centre), each wider and more eccentric than the
 * last. The shaders (shaders.ts) repeat these two constants: keep them in step.
 */
export const ORBIT_SPACING = 0.4
export const ORBIT_ECCENTRICITY = 0.09

/** Semi-major axis of orbit `i` (0-based). */
export function orbitRadius(state: Pick<FrameState, 'orbitBase'>, i: number): number {
  return state.orbitBase * (1 + ORBIT_SPACING * i)
}

/** Eccentricity of orbit `i`: the innermost is a circle around the centre. */
export function orbitEccentricity(i: number): number {
  return ORBIT_ECCENTRICITY * i
}

/**
 * In-plane point of orbit `i` at eccentric anomaly `angle`, focus at the origin, before
 * tilt and roll. The major axis lies along x.
 */
export function orbitPlanePoint(
  state: Pick<FrameState, 'orbitBase'>,
  i: number,
  angle: number,
): [number, number] {
  const a = orbitRadius(state, i)
  const e = orbitEccentricity(i)
  return [a * (Math.cos(angle) - e), a * Math.sqrt(1 - e * e) * Math.sin(angle)]
}

/** Rotation of every orbit ellipse's major axis, fixed per seed so it never jumps. */
export function orbitRoll(seed: number): number {
  return ((((seed >>> 8) % 1000) / 1000) * 0.5 - 0.25) * Math.PI * 0.5
}

/** Slots up to the last planet with a radius (a planet growing from 0 still counts once it has one). */
export function planetSlotsInUse(state: Pick<FrameState, 'planets'>): number {
  for (let i = state.planets.length - 1; i >= 0; i--) if (state.planets[i]!.radius > 0) return i + 1
  return 0
}
