import { availableFor, type StoryDefinition, type ViewModel } from '@unwrapped/model'

import { actScene, preloadStoryText, storyFrame } from '@/stories/common'

import { MonthGuess } from './month-guess'
import {
  answerText,
  guessAnnounce,
  guessValue,
  monthText,
  peakText,
  questionText,
  T12G_TIMING,
} from './model'

/** Waiting for the guess: the commit field from far away, every particle lit. */
function guessScene(vm: ViewModel) {
  return actScene(vm, {
    act: 1,
    camera: { center: { x: 0, y: -0.2 }, zoom: 0.9 },
    nebula: 0.5,
    orbits: vm.meta.has.agent ? 1 : 0,
    litRatio: 1,
  })
}

/** The card shows the answer, never the guess. */
function shareFrame(vm: ViewModel) {
  const g = guessValue(vm)
  const scene = guessScene(vm)
  if (!g) return storyFrame('month-guess', 1, scene, { kicker: null, hero: '' })
  return storyFrame('month-guess', 1, scene, {
    kicker: questionText(g),
    hero: answerText(g),
    support: [peakText(g)],
  })
}

export const monthGuessStory: StoryDefinition = {
  id: 'month-guess',
  act: 1,
  duration: 'interactive',
  interactive: T12G_TIMING,
  available: (vm) => availableFor('month-guess')(vm) && guessValue(vm) !== null,
  scene: guessScene,
  prepare: (vm) => {
    const g = guessValue(vm)
    return preloadStoryText(
      g ? [questionText(g), answerText(g), peakText(g), ...g.options.map(monthText)] : [],
    )
  },
  Component: MonthGuess,
  shareFrame,
  announce: guessAnnounce,
}
