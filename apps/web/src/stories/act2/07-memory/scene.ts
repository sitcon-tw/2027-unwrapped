import type { UniverseScene, ViewModel } from '@unwrapped/model'

import { act2Scene, type Act2SceneOptions } from '../common/scene'
import { chatMembers, type MemoryPageId, memoryValue } from './model'

/**
 * Without git or agent data (the person brought only the web AI) the universe has no commits to
 * draw: it still gets a quiet field of particles, so the planet is not alone in the dark.
 */
const QUIET_FIELD = 420

/** How lit the planet is on the first page: how much the AI says it remembers. */
const RECALL_LIT = { rich: 0.9, some: 0.7, thin: 0.35 } as const

/** The camera after the arc's line has been drawn: a little closer, the planet fully lit. */
export const ARC_LIT = { from: 0.3, to: 0.9 } as const

/**
 * The nine pages share act 2's frame (your planet in the middle, storyboard §0.5); each moves
 * only a few fields, so the tween between neighbours stays short:
 * portrait glows by how much it remembers; topics get one orbit per thread; the ritual dims the
 * sky to the hour; the moments flare Signal Pink; the blind spot pulls in close and goes quiet;
 * the arc lights up as it is drawn (memory.tsx); the chat has one orbit per member; the persona
 * lights every orbit; the closing pulls back into a still, dark field.
 */
function options(vm: ViewModel, id: MemoryPageId): Act2SceneOptions {
  switch (id) {
    case 'memory-portrait': {
      const recall = memoryValue(vm, id)?.recall
      return { halftone: 0.95, litRatio: recall ? RECALL_LIT[recall] : 0.7 }
    }
    case 'memory-topics':
      return { orbits: Math.max(1, memoryValue(vm, id)?.topics.length ?? 1), litRatio: 0.55 }
    case 'memory-ritual': {
      const slot = memoryValue(vm, id)?.slot
      const night = slot === 'late-night' || slot === 'evening' || slot === 'dawn'
      return { orbits: 1, litRatio: night ? 0.3 : 0.6, nebula: night ? 0.55 : 1 }
    }
    case 'memory-moments':
      // As in 2.2 (anger): the orbits pick up Signal Pink.
      return {
        orbits: memoryValue(vm, id)?.harshest ? 2 : 1,
        litRatio: 0.55,
        palette: memoryValue(vm, id)?.harshest ? { accent: 'signal' } : {},
      }
    case 'memory-blindspot':
      // Closer and quieter: the page where it sees through you.
      return { orbits: 0, litRatio: 0.25, nebula: 0.5, camera: { zoom: 1.35 } }
    case 'memory-arc':
      return { orbits: 1, litRatio: ARC_LIT.from, nebula: 0.8 }
    case 'memory-group-chat': {
      const members = chatMembers(memoryValue(vm, id)?.messages ?? []).length
      return { orbits: Math.min(Math.max(members, 1), 4), litRatio: 0.6, nebula: 0.6 }
    }
    case 'memory-persona':
      return { orbits: 4, litRatio: 0.6, nebula: 0.6 }
    case 'memory-unasked':
      return { orbits: 0, litRatio: 0.3, nebula: 0.45, camera: { zoom: 1.05 } }
  }
}

export function memoryScene(vm: ViewModel, id: MemoryPageId): UniverseScene {
  const scene = act2Scene(vm, options(vm, id))
  return scene.particles > 0 ? scene : { ...scene, particles: QUIET_FIELD }
}
