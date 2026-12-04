/**
 * Story share frames (storyboard §0.4): the page's last frame plus the shared
 * brand / footer frame that C6a's story template draws. Stories describe
 * their content in this one shape so a single template can lay out any of
 * them; the template adds brand, act tag, footer, URL and 042°.
 */
import type { Act, CardSpec, StoryId, UniverseScene } from '@unwrapped/model'

export interface StoryFrameContent {
  /** Z1: the page's kicker / label. */
  kicker: string | null
  /** Z2: the hero, already formatted (final value, not mid-count). */
  hero: string
  /** Unit or suffix set smaller next to the hero. */
  heroUnit?: string | null
  /** Z3: supporting lines, top to bottom. */
  support?: readonly string[]
  /** Z4: small clue line (42 hints, notes); null when none. */
  clue?: string | null
  /** A filled bar 0..1 (the prologue's progress bar at 100%). */
  meter?: number | null
  /** Small badge caption (e.g. 巴別魚) when the page shows one. */
  badge?: string | null
}

/** A story's share-frame spec; `utm_content=story-<id>`, no personal data in the URL. */
export function storyFrame(
  storyId: StoryId,
  act: Act,
  scene: UniverseScene,
  content: StoryFrameContent,
): CardSpec<'story'> {
  return {
    kind: 'story',
    storyId,
    // The last frame: every particle lit.
    scene: { ...scene, litRatio: 1 },
    data: {
      act,
      kicker: content.kicker,
      hero: content.hero,
      heroUnit: content.heroUnit ?? null,
      support: content.support ?? [],
      clue: content.clue ?? null,
      badge: content.badge ?? null,
      meter: content.meter ?? null,
    },
    utmContent: `story-${storyId}`,
  }
}
