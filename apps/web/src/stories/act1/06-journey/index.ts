import { act1Copy } from '@unwrapped/content/copy/act1'
import {
  availableFor,
  type ShareFrameOptions,
  type StoryDefinition,
  type ViewModel,
} from '@unwrapped/model'

import { preloadStoryText, sharedRepoName, storyFrame } from '@/stories/common'

import { Journey, JOURNEY_MS } from './journey'
import { journeyAnnounce, journeyRepos, journeyValue, repoName, streakText } from './model'
import { journeyScene } from './scene'

/**
 * With a private repo among the three, the frame draws the top public repos instead unless the
 * user included private repos (`opts.revealPrivate`).
 */
function shareFrame(vm: ViewModel, opts?: ShareFrameOptions) {
  const j = journeyValue(vm)
  const scene = journeyScene(vm)
  if (!j) return storyFrame('answer-journeys', 1, scene, { kicker: null, hero: '' })
  const shown =
    opts?.revealPrivate !== true && j.repos.some((r) => r.isPrivate) && j.publicRepos
      ? j.publicRepos
      : journeyRepos(j)
  const [top, ...rest] = shown.slice(0, 3)
  const line = (r: NonNullable<typeof top>) =>
    [sharedRepoName(r, opts), streakText(r)].filter((x): x is string => x !== null).join(' · ')
  return storyFrame('answer-journeys', 1, scene, {
    kicker: act1Copy.journeyLabel.text,
    hero: top ? sharedRepoName(top, opts) : '',
    support: [...(top && streakText(top) ? [streakText(top)!] : []), ...rest.map(line)],
  })
}

export const journeyStory: StoryDefinition = {
  id: 'answer-journeys',
  act: 1,
  duration: JOURNEY_MS,
  available: (vm) => availableFor('answer-journeys')(vm) && journeyValue(vm) !== null,
  scene: journeyScene,
  prepare: (vm) => {
    const j = journeyValue(vm)
    return preloadStoryText([
      act1Copy.journeyLabel.text,
      act1Copy.journeyPeak.text,
      ...(j ? journeyRepos(j).flatMap((r) => [repoName(r), streakText(r)]) : []),
    ])
  },
  Component: Journey,
  shareFrame,
  announce: journeyAnnounce,
}
