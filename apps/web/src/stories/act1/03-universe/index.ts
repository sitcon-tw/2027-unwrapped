import { act1Copy } from '@unwrapped/content/copy/act1'
import { availableFor, type StoryDefinition, type ViewModel } from '@unwrapped/model'

import { formatNumber, preloadStoryText, storyFrame } from '@/stories/common'

import {
  compositionAnnounce,
  compositionValue,
  drawnPlanets,
  loadBabelFish,
  topLabelText,
} from './model'
import { universeScene } from './scene'
import { UniverseComposition, UNIVERSE_MS } from './universe-composition'

function shareFrame(vm: ViewModel) {
  const c = compositionValue(vm)
  const scene = universeScene(vm)
  if (!c) return storyFrame('universe-composition', 1, scene, { kicker: null, hero: '' })
  const [top, ...rest] = drawnPlanets(c)
  return storyFrame('universe-composition', 1, scene, {
    kicker: `${formatNumber(c.languageCount)} ${act1Copy.planetsUnit.text}`,
    hero: top ? topLabelText(top) : '',
    support: rest.map((p) => p.name),
    badge: c.babelFish ? act1Copy.babelFish.text : null,
  })
}

export const universeStory: StoryDefinition = {
  id: 'universe-composition',
  act: 1,
  duration: UNIVERSE_MS,
  available: (vm) => availableFor('universe-composition')(vm) && compositionValue(vm) !== null,
  scene: universeScene,
  prepare: async (vm) => {
    const c = compositionValue(vm)
    await Promise.all([
      preloadStoryText([
        act1Copy.planetsUnit.text,
        act1Copy.babelFish.text,
        ...(c ? drawnPlanets(c).map((p, i) => (i === 0 ? topLabelText(p) : p.name)) : []),
      ]),
      c?.babelFish ? loadBabelFish().catch(() => {}) : null,
    ])
  },
  Component: UniverseComposition,
  shareFrame,
  announce: compositionAnnounce,
}
