// Universe scenes for the entry flow (storyboard §F). The camera starts outside the galaxy and
// steps a little closer on every page: "you are getting closer to your universe".

import type { UniverseScene } from '@unwrapped/model'

import type { AuthStage } from '@/auth/github'
import { HOST_FIRST_SCENE } from '@/universe/host'

import type { ModuleSelection } from './modules'

export type FlowStep = 'home' | 'modules' | 'prompt' | 'paste' | 'data' | 'auth' | 'settings'

const ZOOM: Record<FlowStep, number> = {
  home: 0.62,
  settings: 0.62,
  modules: 0.72,
  auth: 0.72,
  prompt: 0.82,
  paste: 0.9,
  data: 0.98,
}

/** F1: far away, the galaxy turning slowly in the lower half, nothing lit. */
export function homeScene(): UniverseScene {
  return HOST_FIRST_SCENE
}

function closer(step: FlowStep, base: UniverseScene = HOST_FIRST_SCENE): UniverseScene {
  const zoom = ZOOM[step]
  // Step by step the galaxy rises from the lower half towards the centre.
  const y = 0.55 - (zoom - ZOOM.home) * 1.4
  return { ...base, camera: { ...base.camera, zoom, center: { x: 0, y } } }
}

/**
 * F2: each local module lights its own region, so the switch explains itself: git → disc
 * particles, agent → orbits, shell → outer ring dots, semantic → black-hole outline, leaks → a
 * pink signal point.
 */
export function modulesScene(sel: ModuleSelection): UniverseScene {
  const base = closer('modules')
  const nebula = [...base.nebula]
  if (sel.shell)
    nebula.push({ center: { x: 0, y: -0.9 }, radius: 1.5, intensity: 0.22, color: 'cream' })
  if (sel.leaks)
    nebula.push({ center: { x: 0.62, y: -0.55 }, radius: 0.14, intensity: 1.1, color: 'signal' })
  return {
    ...base,
    nebula,
    litRatio: sel.git ? 0.35 : 0,
    orbits: { ...base.orbits, count: sel.agent ? 4 : 1 },
    blackHole: { center: base.blackHole.center, radius: sel.semantic ? 0.08 : 0 },
  }
}

/** F3: closer; a faint point flickers in the centre, where the collector will run. */
export function promptScene(): UniverseScene {
  const base = closer('prompt')
  return {
    ...base,
    nebula: [
      ...base.nebula,
      { center: { x: 0, y: -0.9 }, radius: 0.07, intensity: 1.4, color: 'celestial' },
    ],
    vortexSpeed: 1,
  }
}

/**
 * F9–F10: the web AI's part looks somewhere else. F3–F5 light the galaxy's centre (the collector
 * on this computer); here the camera turns to a lavender glow off to one side, where the
 * conversations are, so the two copy-and-paste parts do not read as the same page twice. When
 * the answer has been read, the glow brightens.
 */
export function memoryScene(answered = false): UniverseScene {
  const base = closer('prompt')
  const glow = { x: -0.6, y: -0.55 }
  return {
    ...base,
    camera: { ...base.camera, center: { x: -0.35, y: base.camera.center.y } },
    nebula: [
      ...base.nebula,
      {
        center: glow,
        radius: answered ? 0.3 : 0.12,
        intensity: answered ? 1.6 : 1.2,
        color: 'lavender',
      },
    ],
    vortexSpeed: 0.7,
  }
}

/** F4: closer still; on success the centre lights up. */
export function pasteScene(decoded: boolean): UniverseScene {
  const base = promptScene()
  const zoomed = closer('paste', base)
  if (!decoded) return zoomed
  return {
    ...zoomed,
    nebula: [
      ...zoomed.nebula,
      { center: { x: 0, y: -0.9 }, radius: 0.3, intensity: 1.6, color: 'cream' },
    ],
  }
}

/**
 * F5: one particle per commit, lit to 30% as a preview; the camera waits at the galaxy's edge.
 */
export function dataScene(commits: number, seed: number): UniverseScene {
  const base = closer('data')
  return {
    ...base,
    particles: Math.max(200, commits),
    litRatio: 0.3,
    seed,
    camera: { ...base.camera, center: { x: 0.4, y: -0.2 } },
  }
}

/** The morph target when 「開始播放」 is pressed: falling into the galaxy (handed to P0). */
export function fallInScene(from: UniverseScene): UniverseScene {
  return {
    ...from,
    camera: { center: { x: 0, y: -0.9 }, zoom: 1.6, rotation: 0 },
    litRatio: 0.3,
  }
}

export function authScene(stage: AuthStage = 'exchanging', contributions?: number): UniverseScene {
  const base = closer('auth')
  if (stage === 'history' || stage === 'commits') {
    return {
      ...base,
      camera: { ...base.camera, zoom: 0.8 },
      nebula: [
        ...base.nebula,
        { center: { x: 0, y: -0.9 }, radius: 0.24, intensity: 1.3, color: 'celestial' },
      ],
      orbits: { ...base.orbits, count: 4 },
      particles: Math.max(base.particles, contributions ?? 0),
      litRatio: 0.25,
      vortexSpeed: 1.8,
    }
  }
  if (stage === 'profile') {
    return {
      ...base,
      camera: { ...base.camera, zoom: 0.76 },
      nebula: [
        ...base.nebula,
        { center: { x: 0, y: -0.9 }, radius: 0.16, intensity: 1.1, color: 'orbit' },
      ],
      orbits: { ...base.orbits, count: 3 },
      vortexSpeed: 1.5,
    }
  }
  return {
    ...base,
    nebula: [
      ...base.nebula,
      { center: { x: 0, y: -0.9 }, radius: 0.1, intensity: 0.9, color: 'celestial' },
    ],
    orbits: { ...base.orbits, count: 2 },
    vortexSpeed: 1.3,
  }
}
