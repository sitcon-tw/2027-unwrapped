import type { ViewModel } from '@unwrapped/model'

import { act2Scene } from '../common'

function orbitCount(vm: ViewModel): number {
  const l = vm['agent-lineup']
  return l.ok ? Math.min(Math.max(l.value.agents.length, 1), 4) : 1
}

/**
 * 2.2: the orbits pick up a pink noise (Signal as the accent) while the
 * palette stays Lavender.
 */
export function angerScene(vm: ViewModel) {
  return act2Scene(vm, { orbits: orbitCount(vm), palette: { accent: 'signal' } })
}

/** Second beat: looking down on the planet (orbit plane face-on) for the clock ring. */
export function angerTopDown(vm: ViewModel) {
  const s = angerScene(vm)
  return { ...s, orbits: { ...s.orbits, tilt: 0 }, camera: { ...s.camera, zoom: 1.3 } }
}
