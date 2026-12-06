/**
 * Per-story sharing (storyboard §0.2 share button, §0.4 share frame).
 *
 * iOS only opens the share sheet when `navigator.share` runs synchronously
 * inside the tap (no await before it), so the PNG is made ahead of time: while
 * a story is on screen, its `shareFrame(vm)` is rendered with C6a's story
 * template in an idle slot. Leaving the story cancels the job and frees the
 * object URL.
 *
 * P3: the render never runs during the page switch. It waits until the switch has settled
 * (the universe's scene tween, the longest part of it), then for an idle slot; the universe
 * still renders in a worker (universe/offscreen.ts) and the card is drawn and encoded in
 * separate idle slots, so no step is a long task in the story's frames. The share button
 * appears at 70% of the story, well after that.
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
import { duration } from '@/styles/motion'

/** Counter card and utm_content of a story: `story-<id>`. */
export function storyShareCard(id: StoryId): `story-${StoryId}` {
  return `story-${id}`
}

/** The landing page with the story's campaign tags; never any personal data. */
export function storyShareUrl(id: StoryId, base: string = frontendBase()): string {
  return withUtm(base, { source: 'unwrapped', medium: 'card', content: storyShareCard(id) })
}

/** Renders a story share frame to a PNG (the 9:16 story size). */
export type RenderStoryShare = (
  spec: CardSpec<'story'>,
  opts?: { signal?: AbortSignal },
) => Promise<Blob>

/**
 * One idle slot (or the next task where requestIdleCallback is missing). Rejects once `signal`
 * has aborted: a story that is gone stops its card between steps, so a late step never runs in
 * the next switch.
 */
function nextIdle(signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const go = () => (signal?.aborted ? reject(new Error('share render cancelled')) : resolve())
    if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 1000 })
    else setTimeout(go, 1)
  })
}

export const renderStoryShare: RenderStoryShare = (spec, opts) =>
  getCard(
    { template: storyFrameTemplate, spec, size: '9x16' },
    { yieldBetween: () => nextIdle(opts?.signal) },
  )

type Idle = (cb: () => void) => () => void

/** How long a page switch keeps the main thread busy: the universe's scene tween. */
export const SHARE_SETTLE_MS = duration.scene

/** After the switch has settled, the first idle slot. */
const defaultIdle: Idle = (cb) => {
  let idleId: number | null = null
  const timer = setTimeout(() => {
    if (typeof requestIdleCallback === 'function')
      idleId = requestIdleCallback(() => cb(), { timeout: 2000 })
    else cb()
  }, SHARE_SETTLE_MS)
  return () => {
    clearTimeout(timer)
    if (idleId !== null) cancelIdleCallback(idleId)
  }
}

export interface StoryShare {
  /** Player item key the PNG belongs to. */
  key: string
  id: StoryId
  prepared: PreparedShare
  url: string
}

/**
 * A story's live share frame for one visit (`StoryProps.setShareFrame`): it replaces the
 * definition's `shareFrame(vm)`; `spec: null` means nothing to share.
 */
export interface LiveShareFrame {
  /** Player item key the frame belongs to. */
  key: string
  spec: CardSpec<'story'> | null
}

/** The share frame a visit starts with: `shareFrame(vm)` unless `shareable(vm)` says no. */
export function initialShareFrame(
  story: StoryDefinition,
  vm: ViewModel,
): (() => CardSpec<'story'>) | null {
  if (!story.shareFrame || story.shareable?.(vm) === false) return null
  return () => story.shareFrame!(vm)
}

export interface StoryShareOptions {
  render?: RenderStoryShare
  idle?: Idle
  env?: ShareEnv
}

/**
 * The prepared share for the story on screen, or null until its PNG is ready
 * (and always null for a story without `shareFrame`, or whose `shareable(vm)`
 * is false). `story` is null for act cards. Rendering waits for an idle slot
 * and stops when the story changes. `live` (the story's `setShareFrame`)
 * replaces the frame for its item: each new value cancels the pending render
 * and makes the PNG again (latest wins); a null spec hides the button.
 */
export function useStoryShare(
  key: string | null,
  story: StoryDefinition | null,
  vm: ViewModel,
  opts: StoryShareOptions = {},
  live: LiveShareFrame | null = null,
): StoryShare | null {
  const [share, setShare] = useState<StoryShare | null>(null)
  const { render = renderStoryShare, idle = defaultIdle, env } = opts

  const override = live !== null && live.key === key ? live : null
  useEffect(() => {
    if (key === null || !story) return
    let frame: (() => CardSpec<'story'>) | null
    if (override) {
      const { spec } = override
      frame = spec ? () => spec : null
    } else frame = initialShareFrame(story, vm)
    if (!frame) return
    const make = frame
    let cancelled = false
    const abort = new AbortController()
    let made: PreparedShare | null = null
    const cancelIdle = idle(() => {
      if (cancelled) return
      void (async () => {
        try {
          const blob = await render(make(), { signal: abort.signal })
          if (cancelled) return
          made = prepareShare(blob, `sitcon-2027-unwrapped-${story.id}.png`, env)
          setShare({ key, id: story.id, prepared: made, url: storyShareUrl(story.id) })
        } catch (error) {
          if (!cancelled)
            console.error(`[story-player] share frame failed for "${story.id}"`, error)
        }
      })()
    })
    return () => {
      cancelled = true
      abort.abort()
      cancelIdle()
      if (made) releaseShare(made)
      setShare(null)
    }
  }, [key, story, vm, render, idle, env, override])

  return share !== null && share.key === key ? share : null
}
