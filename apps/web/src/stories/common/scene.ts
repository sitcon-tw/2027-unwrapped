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

/**
 * Background light per act (storyboard §0.5 "星雲"), laid out like the key visual's 光 layer and
 * composed like CONCEPT.jpg: the light gathers along the top, the right edge and the bottom of a
 * 9:16 frame, where the text zones (13–86% down, 8% margins, left-aligned) do not reach, and the
 * middle stays dark for the words. Every act carries the key visual's three inks: its own
 * colours, a cream hotspot and a wisp of Signal Pink.
 */
function nebulaFor(act: Act, intensity: number): UniverseScene['nebula'] {
  const { primary, secondary } = ACT_PALETTE[act]
  return [
    { center: { x: 0.7, y: 1.6 }, radius: 0.66, intensity: 1.5 * intensity, color: secondary },
    { center: { x: 1.08, y: 0.15 }, radius: 0.48, intensity: 1.1 * intensity, color: primary },
    { center: { x: -0.45, y: -1.65 }, radius: 0.7, intensity: 1.4 * intensity, color: primary },
    { center: { x: 0.6, y: -1.9 }, radius: 0.48, intensity: 0.8 * intensity, color: secondary },
    { center: { x: -0.85, y: 1.75 }, radius: 0.32, intensity: 0.8 * intensity, color: 'cream' },
    { center: { x: 1.02, y: -0.95 }, radius: 0.32, intensity: 0.6 * intensity, color: 'signal' },
    // Beyond a phone's edges: a wide window shows the 9:16 frame flanked by the galaxy.
    { center: { x: -1.75, y: 0.35 }, radius: 0.75, intensity: 1.2 * intensity, color: secondary },
    { center: { x: 1.8, y: -0.4 }, radius: 0.75, intensity: 1.1 * intensity, color: primary },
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
    // Round a planet the orbits hug it; in open space they sweep wide across the frame, as in
    // the key visual, instead of a tight bullseye round the disc centre.
    orbits: {
      count: opts.orbits ?? 0,
      tilt: 24,
      ...((opts.planets ?? []).length === 0 ? { radius: 0.95 } : {}),
    },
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
