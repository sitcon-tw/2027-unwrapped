import { useEffect, useMemo } from 'react'

import { CardsPage } from '../cards-page'
import { type FixtureRole, fixtureViewModel, isFixtureRole } from './fixtures'
import { installHarness } from './harness'

/** /cards?fixture=<role>: the real page on a fixture, plus `window.__cardTemplates`. */
export function CardsLab() {
  const param = new URLSearchParams(window.location.search).get('fixture')
  const role: FixtureRole = isFixtureRole(param) ? param : 'full'
  const vm = useMemo(() => fixtureViewModel(role), [role])
  useEffect(() => installHarness(), [])
  return <CardsPage vm={vm} />
}
