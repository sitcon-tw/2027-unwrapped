/**
 * Story share frames (storyboard §0.4): the page's last frame plus the shared
 * brand / footer frame that C6a's story template draws. Stories describe
 * their content in this one shape so a single template can lay out any of
 * them; the template adds brand, act tag, footer, URL and 042°.
 */
import { act1Copy } from '@unwrapped/content/copy/act1'
import type { Act, CardSpec, ShareFrameOptions, StoryId, UniverseScene } from '@unwrapped/model'

import type { IllustrationName } from '@/assets/illustrations'

/**
 * A repo's name in a share frame. A private repo's name (OAuth `repo` scope) is drawn only when
 * the user turned on 「在分享圖顯示私人 repo 名稱」; otherwise it reads 「一個私人 repo」, as a
 * repo GitHub could not name (`name: null`) always does. On screen a story shows the name as
 * is: only the user sees the page. `format` shapes a name that is drawn (e.g. without owner).
 */
export function sharedRepoName(
  repo: { name: string | null; isPrivate: boolean },
  opts: ShareFrameOptions = {},
  format: (name: string) => string = (name) => name,
): string {
  if (repo.name === null || (repo.isPrivate && opts.revealPrivate !== true))
    return act1Copy.privateRepo.text
  return format(repo.name)
}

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
  /**
   * The page's illustration (E1 halftone), drawn in the frame's art slot above the hero;
   * `openHoles` is for the cheese (3.1). Omit for text-only frames.
   */
  illustration?: { name: IllustrationName; openHoles?: number } | null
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
      illustration: content.illustration?.name ?? null,
      illustrationHoles: content.illustration?.openHoles ?? null,
    },
    utmContent: `story-${storyId}`,
  }
}
