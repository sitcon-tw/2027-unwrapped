import { act1Copy } from '@unwrapped/content/copy/act1'
import { availableFor, type StoryDefinition, type ViewModel } from '@unwrapped/model'

import { formatNumber, preloadStoryText, storyFrame } from '@/stories/common'

import {
  clueText,
  heroCount,
  labelText,
  openSourceAnnounce,
  openSourceValue,
  repoRows,
  secondaryStats,
  subText,
  unitText,
} from './model'
import { OPEN_SOURCE_MS, OpenSource } from './open-source'
import { openSourceScene } from './scene'

function shareFrame(vm: ViewModel) {
  const o = openSourceValue(vm)
  const scene = openSourceScene(vm)
  if (!o) return storyFrame('open-source', 1, scene, { kicker: null, hero: '' })
  const sub = subText(o)
  const repos = repoRows(o).map((r) =>
    [r.nameWithOwner, r.starsLabel, r.prsLabel].filter(Boolean).join('  '),
  )
  const stats = secondaryStats(o)
  return storyFrame('open-source', 1, scene, {
    kicker: labelText(o),
    hero: `${formatNumber(heroCount(o))} ${unitText(o)}`,
    support: [...(sub ? [sub] : []), ...repos, ...(stats.length ? [stats.join(' · ')] : [])],
    clue: clueText(o),
  })
}

export const openSourceStory: StoryDefinition = {
  id: 'open-source',
  act: 1,
  duration: OPEN_SOURCE_MS,
  available: (vm) => availableFor('open-source')(vm) && openSourceValue(vm) !== null,
  scene: openSourceScene,
  prepare: (vm) => {
    const o = openSourceValue(vm)
    return preloadStoryText([
      act1Copy.ossReposHeading.text,
      ...(o
        ? [
            labelText(o),
            unitText(o),
            subText(o) ?? '',
            clueText(o) ?? '',
            ...o.externalRepos.map((r) => r.nameWithOwner),
            ...secondaryStats(o),
          ]
        : []),
    ])
  },
  Component: OpenSource,
  shareFrame,
  announce: openSourceAnnounce,
}
