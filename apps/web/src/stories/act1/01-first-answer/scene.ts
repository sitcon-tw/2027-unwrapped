import type { ViewModel } from '@unwrapped/model'

import { actScene, commitParticles } from '@/stories/common'

/**
 * Close-up on one lit particle (the first commit); the rest stay dark. With
 * `agentBeat`, the first faint orbit (the first agent request) appears.
 */
export function firstAnswerScene(vm: ViewModel, agentBeat = false) {
  const particles = commitParticles(vm)
  return actScene(vm, {
    act: 1,
    camera: { zoom: 2.4 },
    nebula: 0.6,
    litRatio: particles > 0 ? 1 / particles : 0,
    orbits: agentBeat ? 1 : 0,
  })
}
