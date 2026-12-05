import { act2Copy } from '@unwrapped/content/copy/act2'
import type { StoryDefinition, ViewModel } from '@unwrapped/model'

import { loadIllustration } from '@/stories/common/illustration'
import { formatNumber, preloadStoryText, storyFrame } from '@/stories/common'

import { act2Scene } from '../common'
import { MostlyHarmless } from './leak'
import {
  exampleLine,
  hasFindings,
  LEAK_MS,
  leakAnnounce,
  leakValue,
  stampIllustration,
  stampLevel,
  stampText,
  typeRows,
} from './model'

/** 2.4: the universe dims to 30%; the receipt prints from the middle of the galaxy. */
const leakScene = (vm: ViewModel) => act2Scene(vm, { nebula: 0.3, litRatio: 0.3 })

/**
 * Share frame: total, detail lines and the stamp, but never the two source
 * lines (storyboard: do not publish "I pasted a key myself"). The stamp goes
 * along as `illustration` for C6a's story frame to draw.
 */
function shareFrame(vm: ViewModel) {
  const l = leakValue(vm)
  const scene = leakScene(vm)
  if (!l) return storyFrame('mostly-harmless', 2, scene, { kicker: null, hero: '' })
  const found = hasFindings(l)
  const frame = storyFrame('mostly-harmless', 2, scene, {
    kicker: act2Copy.leakLabel.text,
    hero: found ? formatNumber(l.total) : act2Copy.leakZero.text,
    heroUnit: found ? act2Copy.leakTotalUnit.text : null,
    support: [
      ...typeRows(l).map((r) => `${r.label} ${formatNumber(r.count)}`),
      ...(exampleLine(l) ? [exampleLine(l)!] : []),
    ],
    badge: stampText(l),
  })
  return { ...frame, data: { ...frame.data, illustration: stampIllustration(stampLevel(l)) } }
}

/** 2.4 Mostly Harmless?. Skipped with the Leak module off (or without agent data: 2.0 instead). */
export const mostlyHarmlessStory: StoryDefinition = {
  id: 'mostly-harmless',
  act: 2,
  duration: LEAK_MS,
  available: (vm) => leakValue(vm) !== null,
  scene: leakScene,
  prepare: async (vm) => {
    const l = leakValue(vm)
    await Promise.all([
      l ? loadIllustration(stampIllustration(stampLevel(l))).catch(() => {}) : null,
      preloadStoryText([
        act2Copy.leakLabel.text,
        act2Copy.leakTotalUnit.text,
        act2Copy.leakPasted.text,
        act2Copy.leakRead.text,
        act2Copy.leakZero.text,
        act2Copy.leakRotateLink.text,
        l ? stampText(l) : null,
        l ? exampleLine(l) : null,
        l
          ? typeRows(l)
              .map((r) => r.label)
              .join('')
          : null,
      ]),
    ])
  },
  Component: MostlyHarmless,
  shareFrame,
  announce: leakAnnounce,
}
