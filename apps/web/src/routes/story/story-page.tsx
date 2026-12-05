import type { StoryDefinition, StoryServices, UniverseRenderer, ViewModel } from '@unwrapped/model'
import { useMemo } from 'react'

import { StoryPlayer } from '@/stories/engine'
import { stories as registry } from '@/stories/registry'
import { type StoryUniverse, StoryUniverseProvider } from '@/stories/universe-context'
import { useUniverse } from '@/universe/host'

export interface StoryPageProps {
  vm: ViewModel
  services: StoryServices
  /** Override the universe (tests). By default the app-wide host (universe/host.tsx). */
  universe?: Pick<UniverseRenderer, 'setScene'> | null
  onClose: () => void
  /** After the last story (credits): the cards page. */
  onEnd?: () => void
  /** Story list; defaults to the registry. */
  stories?: readonly StoryDefinition[]
}

/**
 * /story: the registry in the StoryPlayer over the app's one universe
 * (mounted once in the root route, so F5 → P0 never cuts). Stories reach it
 * only through StoryUniverseProvider.
 */
export function StoryPage({
  vm,
  services,
  universe,
  onClose,
  onEnd,
  stories = registry,
}: StoryPageProps) {
  const host = useUniverse()
  // useUniverse() returns a fresh object each render; its functions are stable,
  // so the handles below change only when the host becomes ready.
  const ready = host.ready
  const { setScene, setLitRatio, setDimRects, bodyScreenRect } = host
  const player = useMemo(
    () =>
      universe !== undefined
        ? universe
        : ready
          ? {
              setScene: (s: Parameters<typeof setScene>[0], o: { duration: number }) =>
                setScene(s, o),
            }
          : null,
    [universe, ready, setScene],
  )
  const storyUniverse = useMemo<StoryUniverse | null>(
    () =>
      universe === undefined && ready
        ? { setScene, setLitRatio, setDimRects, bodyScreenRect }
        : null,
    [universe, ready, setScene, setLitRatio, setDimRects, bodyScreenRect],
  )
  return (
    <main data-route="story">
      <StoryUniverseProvider value={storyUniverse}>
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
