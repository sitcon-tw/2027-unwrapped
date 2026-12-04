import type { StoryDefinition, StoryServices, UniverseRenderer, ViewModel } from '@unwrapped/model'
import { useMemo } from 'react'

import { useReducedMotion } from '@/app'
import { StoryPlayer } from '@/stories/engine'
import { stories as registry } from '@/stories/registry'
import { type StoryUniverse, StoryUniverseProvider } from '@/stories/universe-context'

import { type AppUniverse, useAppUniverse } from './universe-host-adapter'
import { useStoryUniverseCanvas } from './use-universe'

export interface StoryPageProps {
  vm: ViewModel
  services: StoryServices
  /** Override the universe (tests). By default the app-wide host (or, until it lands, a page canvas). */
  universe?: Pick<UniverseRenderer, 'setScene'> | null
  onClose: () => void
  /** After the last story (credits): the cards page. */
  onEnd?: () => void
  /** Story list; defaults to the registry. */
  stories?: readonly StoryDefinition[]
}

/** The first story that plays: its scene is the universe's first frame. */
function firstScene(stories: readonly StoryDefinition[], vm: ViewModel) {
  for (const story of stories) {
    try {
      if (story.available(vm)) return story.scene(vm)
    } catch {
      // A broken story is skipped by the player too.
    }
  }
  return null
}

/** The narrow story handle over the app-wide host. */
function hostHandle(host: AppUniverse): StoryUniverse {
  return {
    setLitRatio: (ratio) => host.setLitRatio(ratio),
    setDimRects: (rects) => host.setDimRects(rects),
    setScene: (scene, opts) => host.setScene(scene, opts),
    bodyScreenRect: (body) => host.bodyScreenRect(body),
  }
}

/**
 * /story: the registry in the StoryPlayer over the persistent universe.
 * Stories reach the universe only through StoryUniverseProvider.
 */
export function StoryPage({
  vm,
  services,
  universe,
  onClose,
  onEnd,
  stories = registry,
}: StoryPageProps) {
  const reducedMotion = useReducedMotion()
  const host = useAppUniverse()
  const useHost = universe === undefined && host !== null
  const ownCanvas = universe === undefined && host === null
  const scene = useMemo(() => firstScene(stories, vm), [stories, vm])
  // TODO(C1 merge): the fallback canvas goes away once useAppUniverse() returns the host.
  const { canvasRef, renderer, handle } = useStoryUniverseCanvas(
    ownCanvas ? scene : null,
    reducedMotion,
  )
  const hostStory = useMemo(() => (host ? hostHandle(host) : null), [host])
  const hostPlayer = useMemo(
    () =>
      host
        ? {
            setScene: (s: Parameters<AppUniverse['setScene']>[0], o: { duration: number }) =>
              host.setScene(s, o),
          }
        : null,
    [host],
  )
  const player = useHost ? hostPlayer : ownCanvas ? renderer : universe
  const storyUniverse = useHost ? hostStory : ownCanvas ? handle : null
  return (
    <main data-route="story">
      {ownCanvas ? (
        <canvas
          ref={canvasRef}
          className="pointer-events-none fixed inset-0 h-dvh w-full"
          aria-hidden="true"
          data-universe
        />
      ) : null}
      <StoryUniverseProvider value={storyUniverse}>
        <StoryPlayer
          stories={stories}
          vm={vm}
          services={services}
          universe={player ?? null}
          onClose={onClose}
          onEnd={onEnd}
        />
      </StoryUniverseProvider>
    </main>
  )
}
