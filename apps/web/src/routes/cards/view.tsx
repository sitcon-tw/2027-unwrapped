import { Navigate } from '@tanstack/react-router'
import { buildViewModel } from '@unwrapped/model'
import { lazy, Suspense, useMemo } from 'react'

import { useStore, useYearInputs } from '@/data/store'

import { CardsPage } from './cards-page'

/** Cards from the store: the year's inputs + selections. Nothing to show: home. */
function CardsFromStore() {
  const year = useYearInputs()
  const nickname = useStore((s) => s.payload.nickname)
  const selections = useStore((s) => s.selections)
  const vm = useMemo(
    () =>
      year
        ? buildViewModel(year.payload, year.github, {
            memory: year.memory,
            webExport: year.webExport,
            nickname,
            selections,
          })
        : null,
    [year, nickname, selections],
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
