import type { StoryServices } from '@unwrapped/model'
import { useMemo } from 'react'

import { declineTwin, joinTwin, refreshTwin } from '../api/twins'
import { NO_FEATURES, useStore } from './store'

/**
 * StoryServices for story components: backend features (all false unless the backend is
 * online), backend status, twin state and the twin actions. Re-renders on any of those.
 */
export function useStoryServices(): StoryServices {
  const backend = useStore((s) => s.backend)
  const twin = useStore((s) => s.twin.state)
  return useMemo(
    () => ({
      features: backend.status === 'online' ? backend.features : NO_FEATURES,
      backendStatus: backend.status,
      twin,
      joinTwin,
      declineTwin,
      refreshTwin,
    }),
    [backend, twin],
  )
}
