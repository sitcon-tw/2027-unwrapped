/**
 * Where the background music should be when an item starts. The act 1 card (EXPLORE) appears
 * exactly on the track's drop, the end of its intro: the items before the card count down to
 * it, so with the 5s prologue the track starts after 1.185s of silence and its 3.815s intro
 * ends as the card shows. The track plays through the drop in one source (no gap); the card
 * checks it when it shows (StoryMusic.drop) and starts the hit at once if the music is not
 * there yet. Past the card the music just runs on.
 */
import { TRACK } from '@/audio/story-music'

import { type PlayerItem, timelineOf } from './playlist'

/**
 * Until here (s) the track is a soft pad swell, before the riser (3.72s) into the drop. While it
 * plays, the music follows the story clock (which loses time on long frames, while audio keeps
 * real time) within `MUSIC_TRIM_TOLERANCE_S`: a nudge in the pad is inaudible, a jump at the drop
 * would stutter. So the act 1 card normally shows within a frame or two of the drop.
 */
export const MUSIC_TRIM_UNTIL_S = 3.7
/** Above frame jitter (the clock moves in rAF steps): only real drift is trimmed. */
export const MUSIC_TRIM_TOLERANCE_S = 0.025

/**
 * The act 1 card shows a frame after the prologue's clock completes (the switch's commit,
 * measured at one 60 Hz frame): the intro is aimed that much later, so the drop meets the card.
 */
export const CARD_COMMIT_LAG_S = 0.017

/**
 * Track position (s) for the start of item `index`: the drop minus the timed items still before
 * the act 1 card (negative: silence first). Null past the card, or when an item before it has
 * no fixed length (interactive): the card then lines the music up on its own.
 */
export function musicCue(items: readonly PlayerItem[], index: number): number | null {
  const card = items.findIndex((item) => item.kind === 'act' && item.act === 1)
  if (card < 0 || index > card) return null
  let ms = 0
  for (let i = index; i < card; i++) {
    const item = items[i]
    if (!item) return null
    const spec = timelineOf(item)
    if (spec.kind !== 'timed') return null
    ms += spec.durationMs
  }
  return index === card ? TRACK.dropS : TRACK.dropS - ms / 1000 - CARD_COMMIT_LAG_S
}
