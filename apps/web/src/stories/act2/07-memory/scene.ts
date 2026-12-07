import type { MemoryStoryId, UniverseScene, ViewModel } from '@unwrapped/model'

import { act2Scene, type Act2SceneOptions } from '../common/scene'
import { chatMembers, memoryValue } from './model'

/**
 * Without git or agent data (the person brought only the web AI) the universe has no commits to
 * draw: it still gets a quiet field of particles, so the planet is not alone in the dark.
 */
const QUIET_FIELD = 420

function options(vm: ViewModel, id: MemoryStoryId): Act2SceneOptions {
  switch (id) {
    case 'memory-portrait':
      return { halftone: 0.95, litRatio: 0.7 }
    case 'memory-topics':
      return { orbits: Math.max(1, memoryValue(vm, id)?.topics.length ?? 1), litRatio: 0.5 }
    case 'memory-peak-time':
      return { orbits: 1, litRatio: 0.4 }
    case 'memory-dumbest':
      return { orbits: 1, litRatio: 0.5 }
    case 'memory-harshest':
      // As in 2.2 (anger): the orbits pick up Signal Pink.
      return { orbits: 2, litRatio: 0.5, palette: { accent: 'signal' } }
    case 'memory-catchphrase':
      return { orbits: 1, litRatio: 0.6 }
    case 'memory-group-chat': {
      const members = chatMembers(memoryValue(vm, id)?.messages ?? []).length
      return { orbits: Math.min(Math.max(members, 1), 4), litRatio: 0.6, nebula: 0.6 }
    }
    case 'memory-persona':
      return { orbits: 4, litRatio: 0.6, nebula: 0.6 }
    case 'memory-unasked':
      return { orbits: 0, litRatio: 0.3 }
  }
}

export function memoryScene(vm: ViewModel, id: MemoryStoryId): UniverseScene {
  const scene = act2Scene(vm, options(vm, id))
  return scene.particles > 0 ? scene : { ...scene, particles: QUIET_FIELD }
}
