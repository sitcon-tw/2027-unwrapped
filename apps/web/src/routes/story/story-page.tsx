import type { StoryServices, UniverseRenderer, ViewModel } from '@unwrapped/model'

import { StoryPlayer } from '@/stories/engine'
import { stories } from '@/stories/registry'

export interface StoryPageProps {
  vm: ViewModel
  services: StoryServices
  universe?: Pick<UniverseRenderer, 'setScene'> | null
  onClose: () => void
  /** After the last story (credits): the cards page. */
  onEnd?: () => void
}

/**
 * The /story playback shell: the real registry in the StoryPlayer. The app
 * (B8) supplies the ViewModel, services and universe; until a ViewModel
 * exists the route renders an empty main.
 */
export function StoryPage({ vm, services, universe, onClose, onEnd }: StoryPageProps) {
  return (
    <main data-route="story">
      <StoryPlayer
        stories={stories}
        vm={vm}
        services={services}
        universe={universe}
        onClose={onClose}
        onEnd={onEnd}
      />
    </main>
  )
}
