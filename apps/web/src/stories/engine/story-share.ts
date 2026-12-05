/**
 * Per-story sharing (storyboard §0.2 share button, §0.4 share frame).
 *
 * iOS only opens the share sheet when `navigator.share` runs synchronously
 * inside the tap (no await before it), so the PNG is made ahead of time: while
 * a story is on screen, its `shareFrame(vm)` is rendered with C6a's story
 * template in an idle slot. Leaving the story cancels the job and frees the
 * object URL.
 */
import type { CardSpec, StoryDefinition, StoryId, ViewModel } from '@unwrapped/model'
import { useEffect, useState } from 'react'

import { withUtm } from '@/analytics'
import {
  getCard,
  type PreparedShare,
  prepareShare,
  releaseShare,
  type ShareEnv,
} from '@/cards/compositor'
import { storyFrameTemplate } from '@/cards/templates'
import { frontendBase } from '@/data/uploads'

/** Counter card and utm_content of a story: `story-<id>`. */
export function storyShareCard(id: StoryId): `story-${StoryId}` {
  return `story-${id}`
}

/** The landing page with the story's campaign tags; never any personal data. */
export function storyShareUrl(id: StoryId, base: string = frontendBase()): string {
  return withUtm(base, { source: 'unwrapped', medium: 'card', content: storyShareCard(id) })
}

/** Renders a story share frame to a PNG (the 9:16 story size). */
export type RenderStoryShare = (spec: CardSpec<'story'>) => Promise<Blob>

export const renderStoryShare: RenderStoryShare = (spec) =>
  getCard({ template: storyFrameTemplate, spec, size: '9x16' })

type Idle = (cb: () => void) => () => void

const defaultIdle: Idle = (cb) => {
  if (typeof requestIdleCallback === 'function') {
    const id = requestIdleCallback(() => cb(), { timeout: 2000 })
    return () => cancelIdleCallback(id)
  }
  const id = setTimeout(cb, 1)
  return () => clearTimeout(id)
}

export interface StoryShare {
  /** Player item key the PNG belongs to. */
  key: string
  id: StoryId
  prepared: PreparedShare
  url: string
}

export interface StoryShareOptions {
  render?: RenderStoryShare
  idle?: Idle
  env?: ShareEnv
}

/**
 * The prepared share for the story on screen, or null until its PNG is ready
 * (and always null for a story without `shareFrame`). `story` is null for act
 * cards. Rendering waits for an idle slot and stops when the story changes.
 */
export function useStoryShare(
  key: string | null,
  story: StoryDefinition | null,
  vm: ViewModel,
  opts: StoryShareOptions = {},
): StoryShare | null {
  const [share, setShare] = useState<StoryShare | null>(null)
  const { render = renderStoryShare, idle = defaultIdle, env } = opts

  useEffect(() => {
    if (key === null || !story?.shareFrame) return
    const frame = story.shareFrame.bind(story)
    let cancelled = false
    let made: PreparedShare | null = null
    const cancelIdle = idle(() => {
      if (cancelled) return
      void (async () => {
        try {
          const blob = await render(frame(vm))
          if (cancelled) return
          made = prepareShare(blob, `sitcon-2027-unwrapped-${story.id}.png`, env)
          setShare({ key, id: story.id, prepared: made, url: storyShareUrl(story.id) })
        } catch (error) {
          console.error(`[story-player] share frame failed for "${story.id}"`, error)
        }
      })()
    })
    return () => {
      cancelled = true
      cancelIdle()
      if (made) releaseShare(made)
      setShare(null)
    }
  }, [key, story, vm, render, idle, env])

  return share !== null && share.key === key ? share : null
}
