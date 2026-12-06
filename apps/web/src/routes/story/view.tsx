import { Navigate, useNavigate } from '@tanstack/react-router'
import { buildViewModel, type ViewModel } from '@unwrapped/model'
import { lazy, Suspense, useCallback, useMemo, useState } from 'react'

import { useStoryServices } from '@/data/services'
import { hasYear, store, useStore } from '@/data/store'
import { cardsNavigation } from '@/routes/cards/morph'

import { StoryPage } from './story-page'

/**
 * The stories' ViewModel from payload + GitHub, or from GitHub alone after the F3 skip; null
 * when there is neither. Never rebuilt
 * on `selections`: stories write those while they play (3.2 verdict, 3.3 question), and a new
 * VM would make the player reload the current story. Selections are read once, at the start
 * (a replay keeps an earlier draft); the cards page reads them live.
 */
export function useStoryViewModel(): ViewModel | null {
  const payload = useStore((s) => s.payload.payload)
  const nickname = useStore((s) => s.payload.nickname)
  const expectedNonce = useStore((s) => s.payload.expectedNonce)
  const github = useStore((s) => s.github.snapshot)
  const githubOnly = useStore((s) => s.payload.githubOnly)
  // The CTA date switch (3.3) is decided once per visit.
  const [now] = useState(() => Date.now())
  return useMemo(
    () =>
      hasYear(payload, githubOnly, github)
        ? buildViewModel(payload, github, {
            nickname,
            expectedNonce,
            now,
            selections: store.getState().selections,
          })
        : null,
    [payload, github, githubOnly, nickname, expectedNonce, now],
  )
}

/** The stories from the store. Nothing to show: home. */
function StoryFromStore() {
  const vm = useStoryViewModel()
  const services = useStoryServices()
  const navigate = useNavigate()
  const onClose = useCallback(() => void navigate({ to: '/' }), [navigate])
  // Last story -> cards: the universe morphs into the first card where View Transitions exist.
  const onEnd = useCallback(() => void navigate(cardsNavigation()), [navigate])
  if (!vm) return <Navigate to="/" replace />
  return <StoryPage vm={vm} services={services} onClose={onClose} onEnd={onEnd} />
}

// Lab flags (?fixture=…) exist only in lab builds: __LAB__ inline so a
// production build drops the lab chunk and ignores the flags.
const LabStory = __LAB__
  ? lazy(() => import('./lab/story-lab').then((m) => ({ default: m.StoryLab })))
  : null

function hasLabFixture(): boolean {
  return new URLSearchParams(window.location.search).has('fixture')
}

export function StoryRoute() {
  if (LabStory && hasLabFixture()) {
    return (
      <Suspense fallback={null}>
        <LabStory />
      </Suspense>
    )
  }
  return <StoryFromStore />
}
