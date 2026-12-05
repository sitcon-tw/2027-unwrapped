import { act1Copy } from '@unwrapped/content/copy/act1'
import { availableFor, type StoryDefinition, type ViewModel } from '@unwrapped/model'

import { formatNumber, preloadStoryText, storyFrame } from '@/stories/common'

import { CommandPlaylist } from './command-playlist'
import { playlistAnnounce, playlistValue, T17_TIMING, typoText } from './model'
import { guessScene, revealScene } from './scene'

/** The playlist and the typo; never the guess (storyboard 1.7). */
function shareFrame(vm: ViewModel) {
  const p = playlistValue(vm)
  const scene = revealScene(vm)
  if (!p) return storyFrame('command-playlist', 1, scene, { kicker: null, hero: '' })
  const [top, ...rest] = p.top
  return storyFrame('command-playlist', 1, scene, {
    kicker: act1Copy.cmdPlaylistLabel.text,
    hero: top ? top.name : '',
    heroUnit: top ? formatNumber(top.count) : null,
    support: rest.slice(0, 3).map((c, i) => `${i + 2}. ${c.name}  ${formatNumber(c.count)}`),
    clue: typoText(p),
  })
}

export const commandPlaylistStory: StoryDefinition = {
  id: 'command-playlist',
  act: 1,
  duration: 'interactive',
  // Storyboard 1.7: the playlist shows for 6s after the hold.
  interactive: T17_TIMING,
  available: (vm) => availableFor('command-playlist')(vm) && playlistValue(vm) !== null,
  scene: guessScene,
  prepare: (vm) => {
    const p = playlistValue(vm)
    return preloadStoryText([
      act1Copy.cmdGuessQuestion.text,
      act1Copy.cmdPlaylistLabel.text,
      ...(p ? p.top.map((c) => c.name) : []),
      p ? typoText(p) : null,
    ])
  },
  Component: CommandPlaylist,
  shareFrame,
  announce: playlistAnnounce,
}
