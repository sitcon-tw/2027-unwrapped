import { act1Copy } from '@unwrapped/content/copy/act1'
import {
  availableFor,
  type ShareFrameOptions,
  type StoryDefinition,
  type ViewModel,
} from '@unwrapped/model'

import {
  actScene,
  preloadStoryText,
  publicFirst,
  sharedRepoName,
  storyFrame,
} from '@/stories/common'

import {
  nameText,
  shareText,
  sinceText,
  stats,
  topProjectAnnounce,
  topProjectValue,
  type TopRepo,
} from './model'
import { TopProject, TOP_PROJECT_MS } from './top-project'

/** One big planet low in the frame: the project that pulled the year around it. */
function topProjectScene(vm: ViewModel) {
  return actScene(vm, {
    act: 1,
    camera: { center: { x: 0, y: 0 }, zoom: 1 },
    nebula: 0.4,
    orbits: vm.meta.has.agent ? 1 : 0,
    planets: [{ center: { x: 0.55, y: 0.95 }, radius: 0.45, halftone: 0.85, color: 'celestial' }],
  })
}

/**
 * A private top repo gives way to the top public one unless the user included private repos
 * (`opts.revealPrivate`); its numbers come along with it.
 */
function shareFrame(vm: ViewModel, opts?: ShareFrameOptions) {
  const top = topProjectValue(vm)
  const scene = topProjectScene(vm)
  if (!top) return storyFrame('top-project', 1, scene, { kicker: null, hero: '' })
  const t = publicFirst<TopRepo>(top, top.publicAlt, opts)
  return storyFrame('top-project', 1, scene, {
    kicker: act1Copy.topProjectLabel.text,
    hero: sharedRepoName(t, opts),
    support: [shareText(t), ...stats(t).map((s) => `${s.value}${s.unit}`)],
    clue: sinceText(t),
  })
}

export const topProjectStory: StoryDefinition = {
  id: 'top-project',
  act: 1,
  duration: TOP_PROJECT_MS,
  available: (vm) => availableFor('top-project')(vm) && topProjectValue(vm) !== null,
  scene: topProjectScene,
  prepare: (vm) => {
    const t = topProjectValue(vm)
    return preloadStoryText([
      act1Copy.topProjectLabel.text,
      t ? nameText(t) : null,
      t ? shareText(t) : null,
      t ? sinceText(t) : null,
      t?.language ?? null,
      ...(t ? stats(t).flatMap((s) => [s.value, s.unit]) : []),
    ])
  },
  Component: TopProject,
  shareFrame,
  announce: topProjectAnnounce,
}
