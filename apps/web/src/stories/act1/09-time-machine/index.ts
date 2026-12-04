import { act1Copy } from '@unwrapped/content/copy/act1'
import { availableFor, type StoryDefinition, type ViewModel } from '@unwrapped/model'

import { formatNumber, preloadStoryText, storyFrame } from '@/stories/common'

import { timeMachineAnnounce, timeMachineValue } from './model'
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
  return storyFrame('time-machine', 1, scene, {
    kicker: act1Copy.timeMachineLabel.text,
    hero: String(t.firstRepoYear),
    support: ends.map((p) => `${p.year}  ${formatNumber(p.total)}`),
  })
}

export const timeMachineStory: StoryDefinition = {
  id: 'time-machine',
  act: 1,
  duration: TIME_MACHINE_MS,
  available: (vm) => availableFor('time-machine')(vm) && timeMachineValue(vm) !== null,
  scene: timeMachineScene,
  prepare: () => preloadStoryText([act1Copy.timeMachineLabel.text]),
  Component: TimeMachine,
  shareFrame,
  announce: timeMachineAnnounce,
}
