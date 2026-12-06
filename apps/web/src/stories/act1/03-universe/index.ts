import { act1Copy } from '@unwrapped/content/copy/act1'
import { availableFor, type StoryDefinition, type ViewModel } from '@unwrapped/model'

import { preloadStoryText, storyFrame } from '@/stories/common'

import {
  compositionAnnounce,
  compositionValue,
  heroText,
  languageText,
  loadBabelFish,
  newLanguagesText,
  quipText,
  rows,
  topLabelText,
} from './model'
import { universeScene } from './scene'
import { UniverseComposition, UNIVERSE_MS } from './universe-composition'

function shareFrame(vm: ViewModel) {
  const c = compositionValue(vm)
  const scene = universeScene(vm)
  if (!c) return storyFrame('universe-composition', 1, scene, { kicker: null, hero: '' })
  const [top, ...rest] = rows(c)
  return storyFrame('universe-composition', 1, scene, {
    kicker: act1Copy.langLead.text,
    hero: top ? heroText(top) : '',
    heroUnit: top ? languageText(top) : null,
    support: [...(top ? [quipText(top)] : []), ...rest.slice(0, 3).map(topLabelText)],
    clue: newLanguagesText(c),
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
    const top = c?.planets[0]
    await Promise.all([
      preloadStoryText([
        act1Copy.langLead.text,
        act1Copy.babelFish.text,
        top ? heroText(top) : null,
        top ? languageText(top) : null,
        top ? quipText(top) : null,
        c ? newLanguagesText(c) : null,
        ...(c ? rows(c).map((p) => p.name) : []),
      ]),
      c?.babelFish ? loadBabelFish().catch(() => {}) : null,
    ])
  },
  Component: UniverseComposition,
  shareFrame,
  announce: compositionAnnounce,
}
