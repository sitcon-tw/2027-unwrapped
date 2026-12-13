import { act3Copy } from '@unwrapped/content/copy/act3'
import { availableFor, type StoryDefinition } from '@unwrapped/model'

import { preloadStoryText } from '@/stories/common'

import {
  answersText,
  fromText,
  quote,
  T32_TIMING,
  verdictAnnounce,
  type VerdictSource,
  verdictsValue,
} from './model'
import { verdictScene } from './scene'
import { verdictShareFrame } from './share'
import { Verdict, MemoryVerdict } from './verdict'

/**
 * The verdict page for one source: the agent's after its stories (2.8), the web AI's after the
 * memory stories (M9). Interactive: pick one of up to three lines for that source's card.
 */
function makeVerdictStory(source: VerdictSource): StoryDefinition {
  const id = source === 'memory' ? 'memory-verdict' : 'agent-verdict'
  return {
    id,
    act: 2,
    duration: 'interactive',
    // Storyboard 3.2: 120 / 2400 / 3600 (dock) / 4100 / 4300 / 5500.
    interactive: T32_TIMING,
    available: (vm) => availableFor(id)(vm) && verdictsValue(vm, source) !== null,
    scene: (vm) => verdictScene(vm, source),
    prepare: (vm) => {
      const v = verdictsValue(vm, source)
      return preloadStoryText([
        act3Copy.verdictListen.text,
        act3Copy.verdictPick.text,
        ...(v ? [answersText(v), fromText(v), ...v.items.map((i) => quote(i.text))] : []),
      ])
    },
    Component: source === 'memory' ? MemoryVerdict : Verdict,
    shareFrame: (vm) => verdictShareFrame(vm, source),
    announce: (vm) => verdictAnnounce(vm, source),
  }
}

export const verdictStory: StoryDefinition = makeVerdictStory('agent')
export const memoryVerdictStory: StoryDefinition = makeVerdictStory('memory')
