import type { UniverseScene } from '@unwrapped/model'

/**
 * The three hero compositions of CONCEPT.jpg, as scenes. Coordinates are in
 * units of half the short side (a 9:16 frame spans y -1.78..1.78).
 *
 * - A: a planet's horizon along the bottom (程式人格卡).
 * - B: orbits around a planet at the right edge (Agent 人格卡).
 * - C: a black-hole vortex near the top (Agent 評語卡).
 */
export type PresetId = 'A' | 'B' | 'C'

export const DEMO_SEED = 422026

export const PRESETS: Record<PresetId, UniverseScene> = {
  A: {
    camera: { center: { x: 0, y: 0 }, zoom: 1, rotation: 0 },
    nebula: [
      { center: { x: 0.68, y: 0.05 }, radius: 0.42, intensity: 1.5, color: 'celestial' },
      { center: { x: 0.74, y: 0.45 }, radius: 0.3, intensity: 1.0, color: 'celestial' },
      { center: { x: 0.45, y: 0.7 }, radius: 0.6, intensity: 0.4, color: 'orbit' },
      { center: { x: 0.3, y: -0.35 }, radius: 0.22, intensity: 0.6, color: 'lavender' },
      { center: { x: -0.6, y: -1.35 }, radius: 0.7, intensity: 0.35, color: 'orbit' },
      { center: { x: 0.9, y: 1.5 }, radius: 0.5, intensity: 0.35, color: 'orbit' },
    ],
    planets: [{ center: { x: 0.25, y: -2.75 }, radius: 1.7, halftone: 0.85, color: 'celestial' }],
    orbits: { count: 2, tilt: 24 },
    blackHole: { center: { x: 0, y: 0 }, radius: 0 },
    particles: 1337,
    litRatio: 1,
    // The composed frame: camera.center is the look-at point.
    focus: { target: 'overview' },
    vortexSpeed: 1,
    palette: { base: 'navy', primary: 'orbit', secondary: 'celestial', accent: 'cream' },
    seed: DEMO_SEED,
    // 42° on this wide orbit falls outside a 9:16 frame; 75° keeps the mark on screen.
    mark042: { orbit: 0, angle: 75 },
  },
  B: {
    // Framed on the orbit system, which then sits at the right edge.
    camera: { center: { x: -1.05, y: 0.55 }, zoom: 0.95, rotation: 0 },
    nebula: [
      { center: { x: 0.7, y: -0.1 }, radius: 0.7, intensity: 0.8, color: 'lavender' },
      { center: { x: 0.85, y: 0.35 }, radius: 0.3, intensity: 0.75, color: 'signal' },
      { center: { x: -0.55, y: -1.25 }, radius: 0.5, intensity: 0.55, color: 'lavender' },
      { center: { x: -0.9, y: -1.7 }, radius: 0.45, intensity: 0.4, color: 'signal' },
      { center: { x: 0.2, y: 0.9 }, radius: 0.7, intensity: 0.22, color: 'orbit' },
    ],
    planets: [{ center: { x: 1.05, y: -0.55 }, radius: 0.28, halftone: 0.6, color: 'lavender' }],
    orbits: { count: 4, tilt: 30 },
    blackHole: { center: { x: 0, y: 0 }, radius: 0 },
    particles: 820,
    litRatio: 1,
    focus: { target: 'orbits' },
    vortexSpeed: 1,
    palette: { base: 'navy', primary: 'lavender', secondary: 'signal', accent: 'cream' },
    seed: DEMO_SEED,
    mark042: { orbit: 2, angle: 222 },
  },
  C: {
    // Framed on the black hole, then looking 0.78 below it so it sits in the upper part.
    camera: { center: { x: 0, y: -0.78 }, zoom: 1, rotation: 0 },
    nebula: [
      { center: { x: 0, y: 0.78 }, radius: 0.62, intensity: 0.85, color: 'lavender' },
      { center: { x: -0.45, y: 0.7 }, radius: 0.45, intensity: 0.7, color: 'orbit' },
      { center: { x: 0.45, y: 0.6 }, radius: 0.4, intensity: 0.65, color: 'signal' },
      { center: { x: 0.65, y: 1.3 }, radius: 0.25, intensity: 0.5, color: 'lavender' },
      { center: { x: -0.3, y: -1.6 }, radius: 0.5, intensity: 0.2, color: 'orbit' },
    ],
    planets: [],
    orbits: { count: 3, tilt: 62 },
    blackHole: { center: { x: 0, y: 0.78 }, radius: 0.34 },
    particles: 1208,
    litRatio: 1,
    focus: { target: 'blackHole' },
    vortexSpeed: 1,
    palette: { base: 'navy', primary: 'lavender', secondary: 'orbit', accent: 'signal' },
    seed: DEMO_SEED,
    mark042: { orbit: 1, angle: 42 },
  },
}
