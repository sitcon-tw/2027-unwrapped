import { act1Copy } from '@unwrapped/content/copy/act1'
import { availableFor, type StoryDefinition, type ViewModel } from '@unwrapped/model'

import { formatNumber, preloadStoryText, storyFrame } from '@/stories/common'

import { repoShort, timeMachineAnnounce, timeMachineValue, yearRows } from './model'
import { timeMachineScene } from './scene'
import { TimeMachine, TIME_MACHINE_MS } from './time-machine'

/** The template draws text only: the line becomes year totals, oldest and newest. */
function shareFrame(vm: ViewModel) {
  const t = timeMachineValue(vm)
  const scene = timeMachineScene(vm)
  if (!t) return storyFrame('time-machine', 1, scene, { kicker: null, hero: '' })
  const first = t.byYear[0]
  const last = t.byYear[t.byYear.length - 1]
  const ends = first && last && first !== last ? [first, last] : []
  const rows = yearRows(t)
  return storyFrame('time-machine', 1, scene, {
    kicker: act1Copy.timeMachineLabel.text,
    hero: String(t.firstRepoYear),
    support: rows.length
      ? rows.slice(-4).map((r) => `${r.year}  ${repoShort(r.name)}`)
      : ends.map((p) => `${p.year}  ${formatNumber(p.total)}`),
  })
}

export const timeMachineStory: StoryDefinition = {
  id: 'time-machine',
  act: 1,
  duration: TIME_MACHINE_MS,
  available: (vm) => availableFor('time-machine')(vm) && timeMachineValue(vm) !== null,
  scene: timeMachineScene,
  prepare: (vm) => {
    const t = timeMachineValue(vm)
    return preloadStoryText([
      act1Copy.timeMachineLabel.text,
      act1Copy.timeMachineYears.text,
      ...(t ? yearRows(t).map((r) => repoShort(r.name)) : []),
    ])
  },
  Component: TimeMachine,
  shareFrame,
  announce: timeMachineAnnounce,
}
