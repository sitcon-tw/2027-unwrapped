import { createRoute, Navigate } from '@tanstack/react-router'
import { buildViewModel } from '@unwrapped/model'
import { lazy, Suspense, useMemo } from 'react'

import { rootRoute } from '@/app/root-route'
import { updateSlice, useStore } from '@/data/store'

import { CardsPage } from './cards-page'

const setSelfMbti = (selfMbti: string | null): void => updateSlice('selections', { selfMbti })

/** Cards from the store: payload + GitHub + quiz + selections. Nothing to show: home. */
function CardsFromStore() {
  const payload = useStore((s) => s.payload.payload)
  const nickname = useStore((s) => s.payload.nickname)
  const github = useStore((s) => s.github.snapshot)
  const quiz = useStore((s) => s.quiz.result)
  const selections = useStore((s) => s.selections)
  const vm = useMemo(
    () =>
      payload || quiz ? buildViewModel(payload, github, quiz, { nickname, selections }) : null,
    [payload, github, quiz, nickname, selections],
  )
  if (!vm) return <Navigate to="/" replace />
  return <CardsPage vm={vm} selfMbti={selections.selfMbti} onSelfMbti={setSelfMbti} />
}

// Lab flag (?fixture=…) exists only in lab builds: __LAB__ inline so production drops it.
const LabCards = __LAB__
  ? lazy(() => import('./lab/cards-lab').then((m) => ({ default: m.CardsLab })))
  : null

function CardsRoute() {
  if (LabCards && new URLSearchParams(window.location.search).has('fixture')) {
    return (
      <Suspense fallback={null}>
        <LabCards />
      </Suspense>
    )
  }
  return <CardsFromStore />
}

export const cardsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/cards',
  component: CardsRoute,
})

export { cardsNavigation, CARD_MORPH_NAME, supportsMorph } from './morph'
