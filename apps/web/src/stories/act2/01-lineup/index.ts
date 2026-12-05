import { act2Copy } from '@unwrapped/content/copy/act2'
import type { StoryDefinition, ViewModel } from '@unwrapped/model'

import { formatNumber, preloadStoryText, storyFrame } from '@/stories/common'

import { AgentLineup } from './lineup'
import {
  isSolo,
  lineup42Text,
  lineupAnnounce,
  lineupAvailable,
  lineupDuration,
  lineupRangeText,
  lineupValue,
  orbitAgents,
  topModels,
} from './model'
import { lineupScene } from './scene'

function shareFrame(vm: ViewModel) {
  const scene = lineupScene(vm)
  if (isSolo(vm)) {
    return storyFrame('agent-lineup', 2, scene, { kicker: null, hero: act2Copy.soloTitle.text })
  }
  const l = lineupValue(vm)
  if (!l) return storyFrame('agent-lineup', 2, scene, { kicker: null, hero: '' })
  return storyFrame('agent-lineup', 2, scene, {
    kicker: act2Copy.lineupLabel.text,
    hero: formatNumber(l.sessions),
    heroUnit: act2Copy.lineupSessionsUnit.text,
    support: [
      orbitAgents(l)
        .map((a) => a.name)
        .join(' · '),
      `${formatNumber(l.charsTyped)} ${act2Copy.lineupWordsUnit.text}`,
    ],
    clue: lineupRangeText(l),
  })
}

/**
 * 2.1 你的 Agent 陣容. Without agent data this slot is 2.0 今年你幾乎都自己來
 * (5s) and act 2 ends there: every other act 2 story needs agent data.
 */
export const agentLineupStory: StoryDefinition = {
  id: 'agent-lineup',
  act: 2,
  duration: lineupDuration,
  available: lineupAvailable,
  scene: lineupScene,
  prepare: (vm) => {
    const l = lineupValue(vm)
    return preloadStoryText([
      act2Copy.soloTitle.text,
      act2Copy.lineupLabel.text,
      act2Copy.lineupSessionsUnit.text,
      act2Copy.lineupWordsUnit.text,
      l ? lineupRangeText(l) : null,
      l ? topModels(l).join('') : null,
      l ? l.agents.map((a) => a.name).join('') : null,
      lineup42Text(vm),
    ])
  },
  Component: AgentLineup,
  shareFrame,
  announce: lineupAnnounce,
}
