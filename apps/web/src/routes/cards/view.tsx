import { Navigate } from '@tanstack/react-router'
import { buildViewModel } from '@unwrapped/model'
import { lazy, Suspense, useMemo } from 'react'

import { hasYear, useStore } from '@/data/store'

import { CardsPage } from './cards-page'

/** Cards from the store: payload (or GitHub alone) + selections. Nothing to show: home. */
function CardsFromStore() {
  const payload = useStore((s) => s.payload.payload)
  const nickname = useStore((s) => s.payload.nickname)
  const github = useStore((s) => s.github.snapshot)
  const githubOnly = useStore((s) => s.payload.githubOnly)
  const selections = useStore((s) => s.selections)
  const vm = useMemo(
    () =>
      hasYear(payload, githubOnly, github)
        ? buildViewModel(payload, github, { nickname, selections })
        : null,
    [payload, github, githubOnly, nickname, selections],
  )
  if (!vm) return <Navigate to="/" replace />
  return <CardsPage vm={vm} />
}

// Lab flag (?fixture=…) exists only in lab builds: __LAB__ inline so production drops it.
const LabCards = __LAB__
  ? lazy(() => import('./lab/cards-lab').then((m) => ({ default: m.CardsLab })))
  : null

export function CardsRoute() {
  if (LabCards && new URLSearchParams(window.location.search).has('fixture')) {
    return (
      <Suspense fallback={null}>
        <LabCards />
      </Suspense>
    )
  }
  return <CardsFromStore />
}
