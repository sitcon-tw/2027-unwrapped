/**
 * Scene builder for stories: one galaxy per user (seeded), with per-act
 * palettes (motion-grammar §8) and the vocabulary of storyboard §0.5.
 * Neighbouring stories differ only in camera and a few fields, so the
 * universe tween between them stays short.
 */
import type { Act, UniverseScene, ViColor, ViewModel } from '@unwrapped/model'

export const ACT_PALETTE: Record<Act, UniverseScene['palette']> = {
  // Prologue: Navy ground, particles not yet lit; cream with a hint of Orbit Blue.
  0: { base: 'navy', primary: 'cream', secondary: 'orbit', accent: 'cream' },
  1: { base: 'navy', primary: 'orbit', secondary: 'celestial', accent: 'cream' },
  2: { base: 'navy', primary: 'lavender', secondary: 'celestial', accent: 'cream' },
  3: { base: 'navy', primary: 'signal', secondary: 'lavender', accent: 'cream' },
}

/** Soft background light per act (storyboard §0.5 "星雲"), centred on the disc. */
function nebulaFor(act: Act, intensity: number): UniverseScene['nebula'] {
  const { primary, secondary } = ACT_PALETTE[act]
  return [
    { center: { x: 0.35, y: 0.55 }, radius: 0.75, intensity: 0.9 * intensity, color: secondary },
    { center: { x: -0.45, y: -0.4 }, radius: 0.6, intensity: 0.6 * intensity, color: primary },
    { center: { x: 0.6, y: -1.3 }, radius: 0.55, intensity: 0.35 * intensity, color: primary },
    { center: { x: -0.7, y: 1.35 }, radius: 0.5, intensity: 0.3 * intensity, color: secondary },
  ]
}

/** One particle per commit; without git, one per answer; never negative. */
export function commitParticles(vm: ViewModel): number {
  const year = vm['year-in-answers']
  if (year.ok) return Math.max(0, year.value.commits)
  return Math.max(0, vm.meta.answers?.count ?? 0)
}

/**
 * Where language planets sit, relative to the largest one at the origin
 * (the disc centre), largest first. The renderer draws up to eight. Slots keep
 * clear of Z1's count (top-left) and the badge in Z3 (bottom-right), and
 * leave room for a label under each planet at 375 px.
 */
export const LANGUAGE_PLANET_SLOTS = [
  { x: 0, y: 0 },
  { x: -0.72, y: -0.95 },
  { x: 0.8, y: 0.75 },
  { x: 0.78, y: -0.55 },
  { x: -0.78, y: 0.5 },
  { x: 0.08, y: -1.3 },
  { x: -0.6, y: -1.8 },
  { x: 0.85, y: 1.45 },
] as const

const PLANET_COLORS: readonly ViColor[] = ['celestial', 'orbit', 'lavender', 'cream']

/** Planet radius from a language's share (permille): area tracks the share. */
export function planetRadius(share: number): number {
  return 0.06 + 0.4 * Math.sqrt(Math.min(Math.max(share, 0), 1000) / 1000)
}

/** Languages as planets (storyboard 1.3), largest first, at most eight. */
export function languagePlanets(vm: ViewModel): UniverseScene['planets'] {
  const section = vm['universe-composition']
  if (!section.ok) return []
  return section.value.planets.slice(0, LANGUAGE_PLANET_SLOTS.length).map((planet, i) => ({
    center: { ...LANGUAGE_PLANET_SLOTS[i]! },
    radius: planetRadius(planet.share),
    halftone: i === 0 ? 0.85 : 0.6,
    color: PLANET_COLORS[i % PLANET_COLORS.length]!,
  }))
}

export interface SceneOptions {
  act: Act
  camera?: Partial<UniverseScene['camera']>
  /** Nebula strength multiplier, 1 = default. */
  nebula?: number
  planets?: UniverseScene['planets']
  orbits?: number
  litRatio?: number
  focus?: UniverseScene['focus']
  palette?: Partial<UniverseScene['palette']>
}

/** The user's galaxy framed for one story. */
export function actScene(vm: ViewModel, opts: SceneOptions): UniverseScene {
  return {
    camera: {
      center: opts.camera?.center ?? { x: 0, y: 0 },
      zoom: opts.camera?.zoom ?? 1,
      rotation: opts.camera?.rotation ?? 0,
    },
    nebula: nebulaFor(opts.act, opts.nebula ?? 1),
    planets: opts.planets ?? [],
    orbits: { count: opts.orbits ?? 0, tilt: 24 },
    blackHole: { center: { x: 0, y: 0 }, radius: 0 },
    particles: commitParticles(vm),
    litRatio: opts.litRatio ?? 1,
    focus: opts.focus ?? { target: 'overview' },
    vortexSpeed: 1,
    palette: { ...ACT_PALETTE[opts.act], ...opts.palette },
    seed: vm.meta.seed,
    mark042: { orbit: 0, angle: 42 },
  }
}
