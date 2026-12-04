import { useEffect, useMemo, useState } from 'react'

import { CardsPage } from '../cards-page'
import { type FixtureRole, fixtureViewModel, isFixtureRole } from './fixtures'
import { installHarness } from './harness'

/** /cards?fixture=<role>: the real page on a fixture, plus `window.__cardTemplates`. */
export function CardsLab() {
  const param = new URLSearchParams(window.location.search).get('fixture')
  const role: FixtureRole = isFixtureRole(param) ? param : 'full'
  const [selfMbti, setSelfMbti] = useState<string | null>(null)
  const vm = useMemo(() => fixtureViewModel(role, { selfMbti }), [role, selfMbti])
  useEffect(() => installHarness(), [])
  return <CardsPage vm={vm} selfMbti={selfMbti} onSelfMbti={setSelfMbti} />
}
