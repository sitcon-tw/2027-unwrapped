import type { CardSize, UniverseScene, ViewModel } from '@unwrapped/model'

import { PRESETS } from '@/universe'

import { placeMark } from './mark'

// Each card's universe: the hero composition of CONCEPT.jpg (A horizon, B orbits,
// C black hole) seeded per person, so two people's cards never look the same
// (PLAN〈每個人的宇宙都不一樣〉): particles by commits, black hole by questions,
// orbits by agents.

export type SceneKind = 'A' | 'B' | 'C' | 'LEAK' | 'GROUP'

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

export interface SceneInputs {
  seed: number
  commits: number | null
  questions: number | null
  agents: number
}

export function sceneInputs(vm: ViewModel): SceneInputs {
  const year = vm['year-in-answers']
  const whys = vm['three-whys']
  const lineup = vm['agent-lineup']
  return {
    seed: vm.meta.seed,
    commits: year.ok ? year.value.commits : (vm.meta.answers?.count ?? null),
    questions: whys.ok ? whys.value.questions : null,
    agents: lineup.ok ? lineup.value.agents.length : 0,
  }
}

/** Black-hole radius by questions; never so small that the number spills out. */
export function blackHoleRadius(questions: number | null): number {
  if (questions === null) return 0.3
  return clamp(0.3 + 0.02 * Math.log2(1 + Math.max(0, questions) / 100), 0.3, 0.4)
}

export function cardScene(kind: SceneKind, size: CardSize, input: SceneInputs): UniverseScene {
  return placeMark(composeScene(kind, size, input), size)
}

function composeScene(kind: SceneKind, size: CardSize, input: SceneInputs): UniverseScene {
  const base = PRESETS[kind === 'LEAK' || kind === 'GROUP' ? 'B' : kind]
  const post = size === '4x5'
  const particles = clamp(Math.round(input.commits ?? base.particles), 120, 4000)
  const orbitCount = clamp(input.agents + 2, 2, 5)
  const scene: UniverseScene = {
    ...base,
    seed: input.seed,
    particles,
    orbits: { ...base.orbits, count: kind === 'A' ? base.orbits.count : orbitCount },
    // Keep the 042° mark on an orbit that exists.
    mark042: {
      ...base.mark042,
      orbit: Math.min(base.mark042.orbit, (kind === 'A' ? base.orbits.count : orbitCount) - 1),
    },
  }
  switch (kind) {
    case 'A':
      // Lift the camera so the horizon band sits just above the footer (CONCEPT.jpg A);
      // 4:5 is shorter and lifts it further.
      return { ...scene, camera: { ...scene.camera, center: { x: 0, y: post ? -0.6 : -0.3 } } }
    case 'C': {
      const radius = blackHoleRadius(input.questions)
      return {
        ...scene,
        blackHole: { ...scene.blackHole, radius },
        // 4:5: the hole sits lower so the brand row stays clear of it.
        camera: post ? { ...scene.camera, center: { x: 0, y: -0.52 } } : scene.camera,
      }
    }
    case 'LEAK':
      return {
        ...scene,
        palette: { base: 'navy', primary: 'signal', secondary: 'lavender', accent: 'cream' },
      }
    default:
      return scene
  }
}
