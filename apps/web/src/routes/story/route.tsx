import { createRoute, Navigate, useNavigate } from '@tanstack/react-router'
import { buildViewModel } from '@unwrapped/model'
import { lazy, Suspense, useCallback, useMemo } from 'react'

import { rootRoute } from '@/app/root-route'
import { useStoryServices } from '@/data/services'
import { useStore } from '@/data/store'

import { StoryPage } from './story-page'

/** The stories from the store: payload + GitHub + quiz → ViewModel. No payload: home. */
function StoryFromStore() {
  const payload = useStore((s) => s.payload.payload)
  const nickname = useStore((s) => s.payload.nickname)
  const expectedNonce = useStore((s) => s.payload.expectedNonce)
  const github = useStore((s) => s.github.snapshot)
  const quiz = useStore((s) => s.quiz.result)
  const selections = useStore((s) => s.selections)
  const services = useStoryServices()
  const navigate = useNavigate()
  const vm = useMemo(
    () =>
      payload
        ? buildViewModel(payload, github, quiz, { nickname, expectedNonce, selections })
        : null,
    [payload, github, quiz, nickname, expectedNonce, selections],
  )
  const onClose = useCallback(() => void navigate({ to: '/' }), [navigate])
  const onEnd = useCallback(() => void navigate({ to: '/cards' }), [navigate])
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

function StoryRoute() {
  if (LabStory && hasLabFixture()) {
    return (
      <Suspense fallback={null}>
        <LabStory />
      </Suspense>
    )
  }
  return <StoryFromStore />
}

export const storyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/story',
  component: StoryRoute,
})
