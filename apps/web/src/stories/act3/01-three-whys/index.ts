import { act3Copy } from '@unwrapped/content/copy/act3'
import { availableFor, type StoryDefinition, type ViewModel } from '@unwrapped/model'

import { CHEESE } from '@/assets/illustrations'
import { formatNumber, preloadStoryText, storyFrame } from '@/stories/common'
import { loadIllustration } from '@/stories/common/illustration'

import { whysScene } from '../common/scene'
import { beatNumber, beats, holeCount, whysAnnounce, whysValue, WHYS_MS } from './model'
import { ThreeWhys } from './three-whys'

/** Last frame: the cheese, the question count and the three numbers side by side. */
function shareFrame(vm: ViewModel) {
  const w = whysValue(vm)
  const scene = whysScene(vm)
  if (!w) return storyFrame('three-whys', 3, scene, { kicker: null, hero: '' })
  // The cheese is the frame's art, with as many holes open as the story ended with.
  return storyFrame('three-whys', 3, scene, {
    kicker: null,
    hero: formatNumber(w.questions),
    heroUnit: act3Copy.whyQuestionsUnit.text,
    support: beats(w).map((b) => `${beatNumber(b)} ${b.label}`),
    illustration: { name: CHEESE, openHoles: holeCount(w) },
  })
}

export const threeWhysStory: StoryDefinition = {
  id: 'three-whys',
  act: 3,
  duration: WHYS_MS,
  available: (vm) => availableFor('three-whys')(vm) && vm.meta.has.agent,
  scene: whysScene,
  prepare: async (vm) => {
    const w = whysValue(vm)
    await Promise.all([
      preloadStoryText([
        act3Copy.whyQuestionsUnit.text,
        ...(w ? beats(w).flatMap((b) => [b.question, b.label, b.unit]) : []),
      ]),
      loadIllustration(CHEESE).catch(() => {}),
    ])
  },
  Component: ThreeWhys,
  shareFrame,
  announce: whysAnnounce,
}
