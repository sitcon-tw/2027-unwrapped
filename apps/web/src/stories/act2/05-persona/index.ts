import { act2Copy } from '@unwrapped/content/copy/act2'
import type { StoryDefinition, ViewModel } from '@unwrapped/model'

import { personaLine, personaName } from '@/cards/templates/labels'
import { preloadStoryText, storyFrame } from '@/stories/common'

import { act2Scene } from '../common'
import {
  AXIS_ENDS,
  AXIS_ORDER,
  compareText,
  mbtiText,
  PERSONA_MS,
  personaAnnounce,
  personaValue,
  axisFraction,
} from './model'
import { AgentPersona } from './persona'

/** Nebula strength under 2.5 (1 = act 2's default). */
export const PERSONA_NEBULA = 0.6

/**
 * 2.5: four orbits, tilted by where the four axes landed (further from the middle, steeper).
 * The nebula is turned down: the axes sit over the planet's glow, and the lavender code letters
 * need >= 4.5:1 there even through the full-strength dim (V1-9).
 */
function personaScene(vm: ViewModel) {
  const p = personaValue(vm)
  const spread = p
    ? p.axes.reduce((s, a) => s + Math.abs(axisFraction(a) - 0.5), 0) / p.axes.length
    : 0
  const scene = act2Scene(vm, { orbits: 4, litRatio: 0.6, nebula: PERSONA_NEBULA })
  return { ...scene, orbits: { count: 4, tilt: Math.round(20 + 80 * spread) } }
}

function shareFrame(vm: ViewModel) {
  const p = personaValue(vm)
  const scene = personaScene(vm)
  if (!p) return storyFrame('agent-persona', 2, scene, { kicker: null, hero: '' })
  const axisLines = AXIS_ORDER.map((k) => {
    const a = p.axes.find((x) => x.axis === k)!
    const ends = AXIS_ENDS[k]
    return `${ends.low} ${Math.round(axisFraction(a) * 100)} ${ends.high}`
  })
  const conditional = [compareText(p), mbtiText(p)].filter((x): x is string => x !== null)
  return storyFrame('agent-persona', 2, scene, {
    kicker: act2Copy.personaLabel.text,
    hero: p.code,
    heroUnit: personaName(p.code),
    support: [personaLine(p.code), ...axisLines],
    clue: conditional.length ? conditional.join(' · ') : null,
  })
}

/** 2.5 你的 Agent 人格. Skipped below 30 human messages. */
export const agentPersonaStory: StoryDefinition = {
  id: 'agent-persona',
  act: 2,
  duration: PERSONA_MS,
  available: (vm) => personaValue(vm) !== null,
  scene: personaScene,
  prepare: (vm) => {
    const p = personaValue(vm)
    return preloadStoryText([
      act2Copy.personaLabel.text,
      ...AXIS_ORDER.flatMap((k) => [AXIS_ENDS[k].low, AXIS_ENDS[k].high]),
      p?.code,
      p ? personaName(p.code) : null,
      p ? personaLine(p.code) : null,
      p ? compareText(p) : null,
      p ? mbtiText(p) : null,
    ])
  },
  Component: AgentPersona,
  shareFrame,
  announce: personaAnnounce,
}
