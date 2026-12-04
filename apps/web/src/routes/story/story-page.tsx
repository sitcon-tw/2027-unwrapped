import type { StoryDefinition, StoryServices, UniverseRenderer, ViewModel } from '@unwrapped/model'
import { useMemo } from 'react'

import { useReducedMotion } from '@/app'
import { StoryPlayer } from '@/stories/engine'
import { stories as registry } from '@/stories/registry'
import { StoryUniverseProvider } from '@/stories/universe-context'

import { useStoryUniverseCanvas } from './use-universe'

export interface StoryPageProps {
  vm: ViewModel
  services: StoryServices
  /** Override the universe (tests). By default the page owns a full-page canvas. */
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

/**
 * /story: the registry in the StoryPlayer over one persistent universe
 * canvas. Stories reach the universe only through StoryUniverseProvider.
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
  const scene = useMemo(() => firstScene(stories, vm), [stories, vm])
  const { canvasRef, renderer, handle } = useStoryUniverseCanvas(
    universe === undefined ? scene : null,
    reducedMotion,
  )
  const player = universe === undefined ? renderer : universe
  return (
    <main data-route="story">
      {universe === undefined ? (
        <canvas
          ref={canvasRef}
          className="pointer-events-none fixed inset-0 h-dvh w-full"
          aria-hidden="true"
          data-universe
        />
      ) : null}
      <StoryUniverseProvider value={universe === undefined ? handle : null}>
        <StoryPlayer
          stories={stories}
          vm={vm}
          services={services}
          universe={player}
          onClose={onClose}
          onEnd={onEnd}
        />
      </StoryUniverseProvider>
    </main>
  )
}
